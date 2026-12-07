// Optional AI fallback for sentences the built-in parser cannot read.
// Works with any OpenAI-compatible chat API. Without a key it is simply off.

import type { Intent } from '@kural/core';

export function llmConfigured() {
  const key = process.env.LLM_API_KEY || '';
  return key.length > 0 && key !== 'your-key-here';
}

const SYSTEM = `You read one sentence spoken by a daily-wage construction worker in Tamil Nadu.
It may mix Tamil, Hindi and English. Reply with JSON only, no other text:
{"intent": "new_job|daily_entry|payment|balance|statement|undo|yes|no|unknown",
 "maistry": string|null, "site": string|null, "rate": number|null,
 "day": 1|0.5|0|null, "overtime_hours": number, "advance": number}
"day" is 1 for full day, 0.5 for half day, 0 for no work. "advance" is money the worker received today.`;

export async function understandWithLLM(text: string, lang?: string) {
  const base = (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.LLM_API_KEY}` },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || 'gpt-4o-mini',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `Language chosen: ${lang || 'unknown'}\nSentence: ${text}` },
        ],
      }),
    });
    if (!res.ok) throw new Error(`AI API returned ${res.status}`);
    const data = await res.json();
    const parsed = JSON.parse(data.choices[0].message.content);
    return {
      intent: parsed.intent as Intent | undefined,
      maistry: (parsed.maistry as string) || null,
      site: (parsed.site as string) || null,
      rate: Number(parsed.rate) || null,
      day: [0, 0.5, 1].includes(parsed.day) ? (parsed.day as number) : null,
      overtime_hours: Number(parsed.overtime_hours) || 0,
      advance: Number(parsed.advance) || 0,
    };
  } finally {
    clearTimeout(timer);
  }
}
