// Request logic behind /api/parse.

import { llmConfigured, understandWithLLM } from './llm.ts';
import { parse, tokenize, warnings } from '@kural/core';
import type { Understanding } from '@kural/core';

export async function understand(body: Record<string, unknown> = {}): Promise<Understanding> {
  const text = String(body.text || '').slice(0, 500);
  const maistries = Array.isArray(body.maistries) ? body.maistries.slice(0, 50).map(String) : [];

  // The built-in parser always runs. If an AI key is set and the parser is unsure,
  // ask the AI model; if that fails for any reason, keep the parser's answer.
  let result = parse(text, { maistries });
  let engine: Understanding['engine'] = 'rules';
  // Money with talk of work but no day ("worked till evening, took 200") is also worth a second reading.
  const WORK = /வேலை|velai|vela|kaam|काम|work|duty|டூட்டி/i;
  const unsure = result.intent === 'unknown' || (result.intent === 'payment' && WORK.test(text));
  if (unsure && llmConfigured()) {
    try {
      const ai = await understandWithLLM(text, typeof body.lang === 'string' ? body.lang : undefined);
      if (ai.intent && ai.intent !== 'unknown') {
        // Money is kept only if that number was said. A model may read the sentence; it may not invent rupees.
        const said = new Set(tokenize(text).flatMap((t) => (typeof t === 'number' ? [t] : typeof t === 'object' ? [t.soft] : [])));
        const spoken = (n: number | null) => (n && said.has(n) ? n : null);
        ai.advance = spoken(ai.advance) ?? 0;
        ai.rate = spoken(ai.rate);
        if (!said.has(ai.overtime_hours)) ai.overtime_hours = ai.overtime_hours ? 1 : 0;
        result = { ...result, ...ai, intent: ai.intent };
        engine = 'ai';
      }
    } catch (err) {
      console.warn('AI parse failed, using rules:', (err as Error).message);
      if (process.env.NODE_ENV !== 'production') {
        // Local development only, beside the voice log.
        void import('node:fs').then((fs) => fs.appendFileSync('voice-debug.log', JSON.stringify({ at: new Date().toISOString(), aiError: (err as Error).message, text }) + '\n')).catch(() => {});
      }
    }
  }
  const job = body.job && typeof body.job === 'object' ? (body.job as { rate: number }) : null;
  const due = typeof body.due === 'number' ? body.due : undefined;
  return { ...result, engine, warnings: warnings(result, job, due) };
}
