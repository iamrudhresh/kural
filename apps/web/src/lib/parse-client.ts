// Reading a sentence: ask the server, and if it cannot be reached use the same
// rule parser here. The money path must not need a network.

import { parse, warnings, type Understanding } from '@kural/core';

type Body = Record<string, unknown>;

function onPhone(body: Body): Understanding {
  const result = parse(String(body.text || '').slice(0, 500), {
    maistries: Array.isArray(body.maistries) ? body.maistries.slice(0, 50).map(String) : [],
  });
  const job = body.job && typeof body.job === 'object' ? (body.job as { rate: number }) : null;
  const due = typeof body.due === 'number' ? body.due : undefined;
  return { ...result, engine: 'rules', warnings: warnings(result, job, due) };
}

export const understandWith = (send: typeof fetch) => async (body: Body): Promise<Understanding> => {
  try {
    const res = await send('/api/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      // A venue network that is connected but dead must not freeze the screen.
      signal: AbortSignal.timeout(15000), // the AI reader can take a few seconds
    });
    if (res.ok) {
      const answer = (await res.json()) as Understanding;
      if (typeof answer?.intent === 'string') return answer;
    }
  } catch {
    /* no network, a timeout or a sign-in page: read it here instead */
  }
  return onPhone(body);
};
