import { appendFileSync } from 'node:fs';
import { understand } from '@/lib/understand';

const LIMIT = 50 * 1024;

export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > LIMIT) return Response.json({ error: 'Too large' }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    return Response.json({ error: 'Send JSON: {"text": "..."}' }, { status: 400 });
  }
  const object = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const answer = await understand(object);
  if (process.env.NODE_ENV !== 'production') {
    // Local development only: what each sentence was understood as.
    const a = answer as unknown as Record<string, unknown>;
    try { appendFileSync('voice-debug.log', JSON.stringify({ at: new Date().toISOString(), parse: object.text, lang: object.lang, intent: a.intent, day: a.day, advance: a.advance }) + '\n'); } catch { /* best effort */ }
  }
  return Response.json(answer, { headers: { 'Cache-Control': 'no-store' } });
}
