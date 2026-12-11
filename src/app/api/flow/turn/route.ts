import { json, preflight, turn } from '../../../../lib/flow/http.ts';

const LIMIT = 32 * 1024;

// One stateless turn: route, extract, read back, plan the connectors. Nothing is
// stored; the caller keeps the read-back and acts only after the speaker's yes.
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > LIMIT) return json({ error: 'Too large' }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    return json({ error: 'Send JSON: {"text": "..."}' }, 400);
  }
  const result = turn(body && typeof body === 'object' ? (body as Record<string, unknown>) : {});
  return 'error' in result ? json(result, 400) : json(result);
}

export function OPTIONS() {
  return preflight();
}
