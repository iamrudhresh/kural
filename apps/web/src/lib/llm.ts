// The AI reader for sentences the built-in parser cannot read.
// Sarvam's chat model by default (the same key as speech), or any OpenAI-compatible API
// through LLM_API_KEY / LLM_BASE_URL / LLM_MODEL. Without a key it is simply off.
//
// The model never decides money on its own: understand.ts keeps an amount only if that
// number was actually said, and the worker still hears the read-back and says yes.

import type { Intent } from '@kural/core';

function settings() {
  const own = process.env.LLM_API_KEY || '';
  if (own && own !== 'your-key-here') {
    return {
      key: own,
      base: (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
      model: process.env.LLM_MODEL || 'gpt-4o-mini',
    };
  }
  const sarvam = process.env.SARVAM_API_KEY || '';
  if (sarvam && process.env.LLM_OFF !== '1') {
    return { key: sarvam, base: 'https://api.sarvam.ai/v1', model: process.env.LLM_MODEL || 'sarvam-105b' };
  }
  return null;
}

export function llmConfigured() {
  return settings() !== null;
}

const SYSTEM = `You read one sentence spoken by a daily-wage construction worker in Tamil Nadu, about his own work.
It may be Tamil, Hindi, English, or a mix, in any script or romanised, and speech recognition may have joined or split words.
Reply with one JSON object only, no other text:
{"intent": "new_job|daily_entry|payment|balance|statement|undo|yes|no|unknown",
 "maistry": string|null, "site": string|null, "rate": number|null,
 "day": 1|0.5|0|null, "day_offset": 0|-1, "overtime_hours": number, "advance": number}
Meanings:
- daily_entry: he says how much he worked. "day" is 1 for a full day (also "morning to evening", "muzhu naal", "poora din"), 0.5 for half a day, 0 for no work or leave. null if he says he worked but not how long (he will be asked).
- payment: he only says money he received, no work.
- advance: rupees he received today, as digits. Only a number he actually said; otherwise 0.
- new_job: a new maistry/contractor and the daily rate. rate = rupees per day.
- balance: he asks how much is still owed. statement: he asks for his account or statement.
- undo: he wants to delete the last entry. yes / no: a short agreement or refusal.
- day_offset -1 if he talks about yesterday.
- unknown if it is about something else. Never guess an amount.`;

/** The JSON object in a reply, even when a reasoning model adds text around it. */
function lastJson(content: string) {
  const end = content.lastIndexOf('}');
  const start = content.lastIndexOf('{', end);
  if (start < 0 || end < 0) throw new Error('No JSON in the AI reply');
  return JSON.parse(content.slice(start, end + 1));
}

/** One retry: the reasoning model now and then returns an empty reply. */
export async function understandWithLLM(text: string, lang?: string) {
  try {
    return await askOnce(text, lang);
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    return askOnce(text, lang);
  }
}

async function askOnce(text: string, lang?: string) {
  const s = settings();
  if (!s) throw new Error('No AI key');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${s.base}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.key}` },
      body: JSON.stringify({
        model: s.model,
        temperature: 0,
        max_tokens: 3000,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `Language chosen: ${lang || 'unknown'}\nSentence: ${text}` },
        ],
      }),
    });
    if (!res.ok) throw new Error(`AI API returned ${res.status}`);
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new Error('Empty AI reply');
    const parsed = lastJson(content);
    return {
      intent: parsed.intent as Intent | undefined,
      maistry: (parsed.maistry as string) || null,
      site: (parsed.site as string) || null,
      rate: Number(parsed.rate) || null,
      day: [0, 0.5, 1].includes(parsed.day) ? (parsed.day as number) : null,
      day_offset: parsed.day_offset === -1 ? -1 : 0,
      overtime_hours: Math.min(12, Math.max(0, Number(parsed.overtime_hours) || 0)),
      advance: Number(parsed.advance) || 0,
    };
  } finally {
    clearTimeout(timer);
  }
}
