// Request logic behind /api/parse.

import { llmConfigured, understandWithLLM } from './llm.ts';
import { parse, warnings } from '@kural/core';
import type { Understanding } from '@kural/core';

export async function understand(body: Record<string, unknown> = {}): Promise<Understanding> {
  const text = String(body.text || '').slice(0, 500);
  const maistries = Array.isArray(body.maistries) ? body.maistries.slice(0, 50).map(String) : [];

  // The built-in parser always runs. If an AI key is set and the parser is unsure,
  // ask the AI model; if that fails for any reason, keep the parser's answer.
  let result = parse(text, { maistries });
  let engine: Understanding['engine'] = 'rules';
  if (result.intent === 'unknown' && llmConfigured()) {
    try {
      const ai = await understandWithLLM(text, typeof body.lang === 'string' ? body.lang : undefined);
      if (ai.intent && ai.intent !== 'unknown') {
        result = { ...result, ...ai, intent: ai.intent };
        engine = 'ai';
      }
    } catch (err) {
      console.warn('AI parse failed, using rules:', (err as Error).message);
    }
  }
  const job = body.job && typeof body.job === 'object' ? (body.job as { rate: number }) : null;
  const due = typeof body.due === 'number' ? body.due : undefined;
  return { ...result, engine, warnings: warnings(result, job, due) };
}
