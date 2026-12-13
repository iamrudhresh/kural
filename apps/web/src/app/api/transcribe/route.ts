import { chooseEngine, sttAvailable, transcribe } from '@/lib/stt';
import { callerOf, fixedWindow } from '@/lib/rate-limit';
import { appendFileSync } from 'node:fs';

// Local development only: one line per recording, to see what Sarvam actually returned.
function devLog(entry: Record<string, unknown>) {
  if (process.env.NODE_ENV === 'production') return;
  try { appendFileSync('voice-debug.log', JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n'); } catch { /* best effort */ }
}

// About 20 sentences with their yes/no answers in ten minutes, per caller. Enough for a
// busy shop or a demo; not enough to drain the key from a public link.
const limiter = fixedWindow(60, 10 * 60 * 1000);

// Credentials are read per request, never at build time.
export const dynamic = 'force-dynamic';

// Base64 grows the payload by a third. 8 MB of base64 is about 6 MB of audio,
// far more than one spoken sentence needs.
const LIMIT = 8 * 1024 * 1024;

export async function POST(request: Request) {
  if (!sttAvailable()) {
    return Response.json(
      { error: 'Speech recognition is not configured on this server.' },
      { status: 503 },
    );
  }

  if (!limiter.take(callerOf(request))) {
    // The phone treats this like any failure and uses the browser's recognition instead.
    devLog({ error: 'rate limited' });
    return Response.json({ error: 'Too many recordings just now. Try again in a few minutes.' }, { status: 429 });
  }

  const raw = await request.text();
  if (raw.length > LIMIT) return Response.json({ error: 'Audio too large' }, { status: 413 });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw || '{}');
    body = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return Response.json({ error: 'Send JSON: {"audio": "<base64>", "lang": "ta-IN"}' }, { status: 400 });
  }

  const audio = typeof body.audio === 'string' ? body.audio : '';
  const lang = typeof body.lang === 'string' ? body.lang : '';
  if (body.mode !== undefined && body.mode !== 'codemix') {
    return Response.json({ error: 'Unsupported recognition mode' }, { status: 400 });
  }
  const mode = body.mode === 'codemix' ? 'codemix' : undefined;
  if (!audio) return Response.json({ error: 'No audio sent' }, { status: 400 });
  if (!lang) return Response.json({ error: 'No language sent' }, { status: 400 });

  try {
    const result = await transcribe({
      audioBase64: audio,
      lang,
      audioFormat: typeof body.audioFormat === 'string' ? body.audioFormat : undefined,
      samplingRate: typeof body.samplingRate === 'number' ? body.samplingRate : undefined,
      mode,
    });
    devLog({ lang, mode, format: body.audioFormat, audioKB: Math.round(audio.length * 0.75 / 1024), engine: result.engine, text: result.text });
    return Response.json(
      { text: result.text, engine: result.engine, detail: result.detail },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    // The worker's phone must never see a credential or a stack trace.
    console.error(`Transcription failed (${chooseEngine()}):`, (err as Error).message);
    devLog({ lang, mode, error: (err as Error).message });
    return Response.json({ error: 'Could not transcribe the audio.' }, { status: 502 });
  }
}
