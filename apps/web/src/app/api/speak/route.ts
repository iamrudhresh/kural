import { callerOf, fixedWindow } from '@/lib/rate-limit';

// Speech out: the read-back, question or answer, spoken in an Indian voice by Sarvam's
// Bulbul v3 model. Most phones and laptops have no Tamil voice of their own, so without this
// the reply is only on screen. When this fails the phone falls back to its own voice.

const limiter = fixedWindow(80, 10 * 60 * 1000);
const LANGS = new Set(['ta-IN', 'hi-IN', 'en-IN', 'te-IN', 'kn-IN', 'ml-IN', 'bn-IN', 'mr-IN', 'gu-IN', 'pa-IN', 'od-IN']);

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const key = process.env.SARVAM_API_KEY || '';
  if (!key) return Response.json({ error: 'Speech is not configured on this server.' }, { status: 503 });
  if (!limiter.take(callerOf(request))) return Response.json({ error: 'Too many replies just now.' }, { status: 429 });

  let body: { text?: unknown; lang?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: 'Send JSON: {"text": "...", "lang": "ta-IN"}' }, { status: 400 });
  }
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 450) : '';
  const lang = typeof body.lang === 'string' && LANGS.has(body.lang) ? body.lang : 'en-IN';
  if (!text) return Response.json({ error: 'No text sent' }, { status: 400 });

  try {
    const res = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, target_language_code: lang, speaker: 'priya', model: 'bulbul:v3', pace: 0.95 }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 200);
      return Response.json({ error: `Speech failed (${res.status})`, detail }, { status: 502 });
    }
    const data = (await res.json()) as { audios?: string[] };
    const audio = data.audios?.[0];
    if (!audio) return Response.json({ error: 'No audio returned' }, { status: 502 });
    return Response.json({ audio, format: 'wav', engine: 'sarvam' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'Speech timed out' }, { status: 504 });
  }
}
