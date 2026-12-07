// Speech to text through Bhashini, India's national language mission.
//
// Two calls, as the ULCA/Dhruva API requires:
//   1. config  — ask which ASR service handles this language, and get a short-lived
//                inference endpoint and key back.
//   2. compute — send the audio to that endpoint.
// The config answer is cached, so normal use is one call per request.
//
// Credentials stay on the server. The browser talks to /api/transcribe, never to
// Bhashini directly, so the ULCA key is never shipped to a phone.

import { sendWithRetry } from './retry.ts';

export const CONFIG_URL = 'https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline';

/** Public MeitY pipeline. Override with BHASHINI_PIPELINE_ID if yours differs. */
export const DEFAULT_PIPELINE_ID = '64392f96daac500b55c543cd';

export interface Credentials {
  userId: string;
  apiKey: string;
  pipelineId: string;
}

export interface TranscribeRequest {
  audioBase64: string;
  /** "ta", "hi", or a browser tag like "ta-IN". */
  lang: string;
  audioFormat?: string;
  samplingRate?: number;
}

export interface TranscribeResult {
  text: string;
  serviceId: string;
}

type Fetcher = (url: string | URL, init?: RequestInit) => Promise<Response>;

interface PipelineConfig {
  serviceId: string;
  callbackUrl: string;
  keyName: string;
  keyValue: string;
}

/** "ta-IN" and "ta" both mean Tamil to Bhashini, which wants the bare ISO code. */
export function isoCode(lang: string): string {
  return String(lang || '').toLowerCase().split(/[-_]/)[0];
}

export function credentialsFromEnv(env: NodeJS.ProcessEnv = process.env): Credentials {
  return {
    userId: env.BHASHINI_USER_ID || '',
    apiKey: env.BHASHINI_API_KEY || '',
    pipelineId: env.BHASHINI_PIPELINE_ID || DEFAULT_PIPELINE_ID,
  };
}

export function bhashiniConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  const c = credentialsFromEnv(env);
  return c.userId.length > 0 && c.apiKey.length > 0;
}

async function failure(call: string, res: Response): Promise<Error> {
  let detail = '';
  try {
    detail = (await res.text()).slice(0, 200);
  } catch {
    detail = '';
  }
  return new Error(`Bhashini ${call} call failed with ${res.status}${detail ? `: ${detail}` : ''}`);
}

export function createBhashiniClient(options: {
  credentials: Credentials;
  fetch: Fetcher;
  timeoutMs?: number;
  /** Extra attempts after the first. Default 2. */
  retries?: number;
  sleep?: (ms: number) => Promise<void>;
}) {
  const { credentials, fetch: fetcher } = options;
  const timeoutMs = options.timeoutMs ?? 20000;
  const retry = { retries: options.retries, sleep: options.sleep };
  const cache = new Map<string, PipelineConfig>();

  async function post(url: string, headers: Record<string, string>, body: unknown, call: string) {
    const send = async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetcher(url, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(body),
        });
      } finally {
        clearTimeout(timer);
      }
    };

    // Two calls per transcription means two chances to be caught by a cold
    // connection, so both go through the retry.
    const res = await sendWithRetry(send, `Bhashini (${call})`, retry);
    if (!res.ok) throw await failure(call, res);
    return (await res.json()) as Record<string, unknown>;
  }

  /** Which ASR service, endpoint and key to use for this language. */
  async function pipelineFor(code: string): Promise<PipelineConfig> {
    const hit = cache.get(code);
    if (hit) return hit;

    const data = await post(
      CONFIG_URL,
      { userID: credentials.userId, ulcaApiKey: credentials.apiKey },
      {
        pipelineTasks: [{ taskType: 'asr', config: { language: { sourceLanguage: code } } }],
        pipelineRequestConfig: { pipelineId: credentials.pipelineId },
      },
      'config',
    );

    const tasks = (data.pipelineResponseConfig as Array<{
      taskType?: string;
      config?: Array<{ serviceId?: string; language?: { sourceLanguage?: string } }>;
    }>) || [];
    const asr = tasks.find((t) => t.taskType === 'asr') || tasks[0];
    const services = asr?.config || [];
    const match = services.find((s) => s.language?.sourceLanguage === code);
    const serviceId = match?.serviceId;
    if (!serviceId) {
      throw new Error(`Bhashini returned no ASR service for "${code}"`);
    }

    const endpoint = data.pipelineInferenceAPIEndPoint as {
      callbackUrl?: string;
      inferenceApiKey?: { name?: string; value?: string };
    } | undefined;
    const callbackUrl = endpoint?.callbackUrl;
    const keyName = endpoint?.inferenceApiKey?.name;
    const keyValue = endpoint?.inferenceApiKey?.value;
    if (!callbackUrl || !keyName || !keyValue) {
      throw new Error('Bhashini config call returned no inference endpoint or key');
    }

    const config: PipelineConfig = { serviceId, callbackUrl, keyName, keyValue };
    cache.set(code, config);
    return config;
  }

  async function transcribe(req: TranscribeRequest): Promise<TranscribeResult> {
    if (!credentials.userId || !credentials.apiKey) {
      throw new Error('Bhashini is not configured: set BHASHINI_USER_ID and BHASHINI_API_KEY');
    }
    const code = isoCode(req.lang);
    const pipeline = await pipelineFor(code);

    const data = await post(
      pipeline.callbackUrl,
      { [pipeline.keyName]: pipeline.keyValue },
      {
        pipelineTasks: [{
          taskType: 'asr',
          config: {
            language: { sourceLanguage: code },
            serviceId: pipeline.serviceId,
            audioFormat: req.audioFormat || 'wav',
            samplingRate: req.samplingRate || 16000,
          },
        }],
        inputData: { audio: [{ audioContent: req.audioBase64 }] },
      },
      'compute',
    );

    const responses = data.pipelineResponse as Array<{ output?: Array<{ source?: string }> }> | undefined;
    const text = responses?.[0]?.output?.[0]?.source;
    if (typeof text !== 'string') {
      throw new Error('Bhashini compute call returned no transcript');
    }
    return { text, serviceId: pipeline.serviceId };
  }

  return { transcribe, isoCode };
}

/** The client the server routes use, reading credentials from the environment. */
export function bhashiniFromEnv(env: NodeJS.ProcessEnv = process.env) {
  return createBhashiniClient({ credentials: credentialsFromEnv(env), fetch: globalThis.fetch });
}
