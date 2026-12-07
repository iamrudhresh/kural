// Speech to text through Sarvam AI, built for Indian languages.
//
// One call: POST multipart audio, get a transcript. Signup is instant and the
// free credits need no approval, which is why this is the engine the project
// actually runs on. See bhashini.ts for the government stack, which needs an
// approved event registration.
//
// "codemix" mode is worth measuring here: workers mix Tamil or Hindi with
// English in one sentence, which is the case that mode exists for. Which mode
// is better is a question for the accuracy harness, not for a guess.

import { sendWithRetry } from './retry.ts';

export const SARVAM_STT_URL = 'https://api.sarvam.ai/speech-to-text';
export const DEFAULT_MODEL = 'saaras:v4';

export const MODES = ['transcribe', 'translate', 'verbatim', 'translit', 'codemix'] as const;
export type Mode = (typeof MODES)[number];

export interface TranscribeRequest {
  audioBase64: string;
  /** "ta-IN", "hi-IN", a bare "ta", or "unknown" to let Sarvam detect it. */
  lang: string;
  audioFormat?: string;
  mode?: Mode;
}

export interface TranscribeResult {
  text: string;
  engine: 'sarvam';
  languageCode: string | null;
  requestId: string | null;
}

type Fetcher = (url: string | URL, init?: RequestInit) => Promise<Response>;

/** Sarvam wants BCP-47 with the region: "ta" becomes "ta-IN". */
export function languageCode(lang: string): string {
  const raw = String(lang || '').trim();
  if (!raw) return 'unknown';
  if (raw.toLowerCase() === 'unknown') return 'unknown';
  if (raw.includes('-')) return raw;
  return `${raw.toLowerCase()}-IN`;
}

export function sarvamConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.SARVAM_API_KEY || '').length > 0;
}

export function createSarvamClient(options: {
  apiKey: string;
  fetch: Fetcher;
  model?: string;
  mode?: Mode;
  timeoutMs?: number;
  /** Extra attempts after the first. Default 2. */
  retries?: number;
  sleep?: (ms: number) => Promise<void>;
}) {
  const { apiKey, fetch: fetcher } = options;
  const model = options.model || DEFAULT_MODEL;
  const defaultMode: Mode = options.mode || 'transcribe';
  const timeoutMs = options.timeoutMs ?? 30000;
  const retry = { retries: options.retries, sleep: options.sleep };

  async function transcribe(req: TranscribeRequest): Promise<TranscribeResult> {
    if (!apiKey) {
      throw new Error('Sarvam is not configured: set SARVAM_API_KEY');
    }
    const mode = req.mode || defaultMode;
    if (!MODES.includes(mode)) {
      throw new Error(`Unknown Sarvam mode "${mode}". Use one of: ${MODES.join(', ')}`);
    }

    const format = (req.audioFormat || 'wav').replace(/^\./, '').toLowerCase();
    const bytes = Buffer.from(req.audioBase64, 'base64');
    // Rebuilt per attempt: a consumed body cannot be sent twice.
    const buildForm = () => {
      const form = new FormData();
      form.append('file', new File([bytes], `audio.${format}`), `audio.${format}`);
      form.append('model', model);
      form.append('mode', mode);
      form.append('language_code', languageCode(req.lang));
      return form;
    };

    const attempt = async (): Promise<Response> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetcher(SARVAM_STT_URL, {
          method: 'POST',
          signal: controller.signal,
          // Content-Type is set by fetch, with the multipart boundary.
          headers: { 'api-subscription-key': apiKey },
          body: buildForm(),
        });
      } finally {
        clearTimeout(timer);
      }
    };

    const res = await sendWithRetry(attempt, 'Sarvam', retry);

    if (!res.ok) {
      let message = '';
      try {
        const body = (await res.json()) as { error?: { message?: string } };
        message = body?.error?.message || '';
      } catch {
        message = '';
      }
      if (res.status === 402) {
        throw new Error(`Sarvam credits exhausted (quota). Top up at sarvam.ai. ${message}`.trim());
      }
      if (res.status === 429) {
        throw new Error(`Sarvam rate limit reached, retry shortly. ${message}`.trim());
      }
      if (res.status === 403) {
        throw new Error(`Sarvam rejected the API key. ${message}`.trim());
      }
      throw new Error(`Sarvam speech-to-text failed with ${res.status}${message ? `: ${message}` : ''}`);
    }

    const data = (await res.json()) as {
      transcript?: string;
      language_code?: string | null;
      request_id?: string | null;
    };
    if (typeof data.transcript !== 'string') {
      throw new Error('Sarvam returned no transcript');
    }
    return {
      text: data.transcript,
      engine: 'sarvam',
      languageCode: data.language_code ?? null,
      requestId: data.request_id ?? null,
    };
  }

  return { transcribe };
}

export function sarvamFromEnv(env: NodeJS.ProcessEnv = process.env) {
  return createSarvamClient({
    apiKey: env.SARVAM_API_KEY || '',
    fetch: globalThis.fetch,
    model: env.SARVAM_MODEL || DEFAULT_MODEL,
    mode: (env.SARVAM_MODE as Mode) || 'transcribe',
  });
}
