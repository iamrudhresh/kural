import assert from 'node:assert';
import test from 'node:test';
import { CONFIG_URL, createBhashiniClient } from '../src/lib/bhashini.ts';

const CREDS = { userId: 'u-1', apiKey: 'k-1', pipelineId: 'p-1' };

const configReply = (lang = 'ta') => ({
  languages: [{ sourceLanguage: lang }],
  pipelineResponseConfig: [{
    taskType: 'asr',
    config: [
      { serviceId: 'svc-hindi', language: { sourceLanguage: 'hi' } },
      { serviceId: 'svc-tamil', language: { sourceLanguage: 'ta' } },
    ],
  }],
  pipelineInferenceAPIEndPoint: {
    callbackUrl: 'https://dhruva.example/services/inference/pipeline',
    inferenceApiKey: { name: 'Authorization', value: 'inference-token' },
  },
});

const computeReply = (text: string) => ({ pipelineResponse: [{ output: [{ source: text }] }] });

/** Records every call and replies from a queue. */
function fakeFetch(replies: Array<{ status?: number; body: unknown }>) {
  const calls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
  const fetcher = async (url: string | URL, init?: RequestInit) => {
    const next = replies.shift() || { status: 500, body: { error: 'no reply queued' } };
    calls.push({
      url: String(url),
      headers: (init?.headers || {}) as Record<string, string>,
      body: JSON.parse(String(init?.body || '{}')),
    });
    return {
      ok: (next.status || 200) < 400,
      status: next.status || 200,
      json: async () => next.body,
      text: async () => JSON.stringify(next.body),
    } as Response;
  };
  return { fetcher, calls };
}

test('transcribes audio and returns the text Bhashini sent back', async () => {
  const { fetcher } = fakeFetch([{ body: configReply() }, { body: computeReply('innikku full day velai') }]);
  const client = createBhashiniClient({ credentials: CREDS, fetch: fetcher });
  const r = await client.transcribe({ audioBase64: 'AAAA', lang: 'ta' });
  assert.equal(r.text, 'innikku full day velai');
  assert.equal(r.serviceId, 'svc-tamil');
});

test('the config call carries the ULCA credentials as headers', async () => {
  const { fetcher, calls } = fakeFetch([{ body: configReply() }, { body: computeReply('ok') }]);
  await createBhashiniClient({ credentials: CREDS, fetch: fetcher }).transcribe({ audioBase64: 'A', lang: 'ta' });
  assert.equal(calls[0].url, CONFIG_URL);
  assert.equal(calls[0].headers.userID, 'u-1');
  assert.equal(calls[0].headers.ulcaApiKey, 'k-1');
  assert.equal((calls[0].body.pipelineRequestConfig as { pipelineId: string }).pipelineId, 'p-1');
});

test('the compute call goes to the endpoint and key name the config returned', async () => {
  const { fetcher, calls } = fakeFetch([{ body: configReply() }, { body: computeReply('ok') }]);
  await createBhashiniClient({ credentials: CREDS, fetch: fetcher }).transcribe({ audioBase64: 'A', lang: 'ta' });
  assert.equal(calls[1].url, 'https://dhruva.example/services/inference/pipeline');
  assert.equal(calls[1].headers.Authorization, 'inference-token');
  // credentials must not leak to the inference host
  assert.equal(calls[1].headers.ulcaApiKey, undefined);
});

test('the compute call sends the audio and the chosen service', async () => {
  const { fetcher, calls } = fakeFetch([{ body: configReply() }, { body: computeReply('ok') }]);
  await createBhashiniClient({ credentials: CREDS, fetch: fetcher })
    .transcribe({ audioBase64: 'BASE64AUDIO', lang: 'ta', samplingRate: 16000, audioFormat: 'wav' });
  const task = (calls[1].body.pipelineTasks as Array<Record<string, never>>)[0] as unknown as {
    taskType: string; config: { serviceId: string; audioFormat: string; samplingRate: number; language: { sourceLanguage: string } };
  };
  assert.equal(task.taskType, 'asr');
  assert.equal(task.config.serviceId, 'svc-tamil');
  assert.equal(task.config.audioFormat, 'wav');
  assert.equal(task.config.samplingRate, 16000);
  assert.equal(task.config.language.sourceLanguage, 'ta');
  const input = calls[1].body.inputData as { audio: Array<{ audioContent: string }> };
  assert.equal(input.audio[0].audioContent, 'BASE64AUDIO');
});

test('a browser language tag is reduced to the ISO code Bhashini expects', async () => {
  const { fetcher, calls } = fakeFetch([{ body: configReply() }, { body: computeReply('ok') }]);
  await createBhashiniClient({ credentials: CREDS, fetch: fetcher }).transcribe({ audioBase64: 'A', lang: 'ta-IN' });
  const task = (calls[0].body.pipelineTasks as Array<{ config: { language: { sourceLanguage: string } } }>)[0];
  assert.equal(task.config.language.sourceLanguage, 'ta');
});

test('the pipeline config is fetched once and reused', async () => {
  const { fetcher, calls } = fakeFetch([
    { body: configReply() }, { body: computeReply('one') }, { body: computeReply('two') },
  ]);
  const client = createBhashiniClient({ credentials: CREDS, fetch: fetcher });
  assert.equal((await client.transcribe({ audioBase64: 'A', lang: 'ta' })).text, 'one');
  assert.equal((await client.transcribe({ audioBase64: 'B', lang: 'ta' })).text, 'two');
  assert.equal(calls.filter((c) => c.url === CONFIG_URL).length, 1, 'config fetched once');
});

test('a language with no matching service is reported clearly', async () => {
  const { fetcher } = fakeFetch([{ body: configReply() }]);
  const client = createBhashiniClient({ credentials: CREDS, fetch: fetcher });
  await assert.rejects(
    () => client.transcribe({ audioBase64: 'A', lang: 'or' }),
    /no asr service/i,
  );
});

test('an HTTP failure names the call that failed and its status', async () => {
  const { fetcher } = fakeFetch([{ status: 401, body: { message: 'bad key' } }]);
  const client = createBhashiniClient({ credentials: CREDS, fetch: fetcher });
  await assert.rejects(() => client.transcribe({ audioBase64: 'A', lang: 'ta' }), /config.*401/i);
});

test('an unexpected compute response is reported, never returned as empty text', async () => {
  const { fetcher } = fakeFetch([{ body: configReply() }, { body: { unexpected: true } }]);
  const client = createBhashiniClient({ credentials: CREDS, fetch: fetcher });
  await assert.rejects(() => client.transcribe({ audioBase64: 'A', lang: 'ta' }), /no transcript/i);
});

test('missing credentials fail before any network call', async () => {
  const { fetcher, calls } = fakeFetch([]);
  const client = createBhashiniClient({ credentials: { userId: '', apiKey: '', pipelineId: 'p' }, fetch: fetcher });
  await assert.rejects(() => client.transcribe({ audioBase64: 'A', lang: 'ta' }), /not configured/i);
  assert.equal(calls.length, 0, 'nothing was sent');
});

// ---------- Retrying a cold or dropped connection ----------
// Same hazard as Sarvam: Node's fetch abandons a TCP connect after 10 seconds
// and that limit cannot be raised without depending on undici. Bhashini needs
// two calls per transcription, so there are two chances to be caught by it.

function flakyFetch(steps: Array<{ throws?: string; status?: number; body?: unknown }>) {
  const attempts: string[] = [];
  const fetcher = async (url: string | URL) => {
    const next = steps.shift();
    if (!next) throw new Error('unexpected extra attempt');
    const where = String(url) === CONFIG_URL ? 'config' : 'compute';
    attempts.push(next.throws ? `${where}:throw` : `${where}:${next.status || 200}`);
    if (next.throws) {
      const err = new TypeError('fetch failed');
      (err as Error & { cause?: unknown }).cause = { code: next.throws };
      throw err;
    }
    return {
      ok: (next.status || 200) < 400,
      status: next.status || 200,
      json: async () => next.body,
      text: async () => JSON.stringify(next.body),
    } as Response;
  };
  return { fetcher, attempts };
}

const noWait = async () => {};
type Fetcher = (url: string | URL, init?: RequestInit) => Promise<Response>;
const client = (fetcher: Fetcher, extra: Record<string, unknown> = {}) =>
  createBhashiniClient({ credentials: CREDS, fetch: fetcher, sleep: noWait, ...extra });

test('a failed connection on the config call is retried', async () => {
  const { fetcher, attempts } = flakyFetch([
    { throws: 'UND_ERR_CONNECT_TIMEOUT' },
    { body: configReply() },
    { body: computeReply('innikku full day velai') },
  ]);
  const r = await client(fetcher).transcribe({ audioBase64: 'A', lang: 'ta' });
  assert.equal(r.text, 'innikku full day velai');
  assert.deepEqual(attempts, ['config:throw', 'config:200', 'compute:200']);
});

test('a failed connection on the compute call is retried', async () => {
  const { fetcher, attempts } = flakyFetch([
    { body: configReply() },
    { throws: 'ENOTFOUND' },
    { body: computeReply('recovered') },
  ]);
  const r = await client(fetcher).transcribe({ audioBase64: 'A', lang: 'ta' });
  assert.equal(r.text, 'recovered');
  assert.deepEqual(attempts, ['config:200', 'compute:throw', 'compute:200']);
});

test('when the connection never opens the error names the call and says so', async () => {
  const { fetcher, attempts } = flakyFetch([
    { throws: 'UND_ERR_CONNECT_TIMEOUT' }, { throws: 'UND_ERR_CONNECT_TIMEOUT' },
  ]);
  await assert.rejects(
    () => client(fetcher, { retries: 1 }).transcribe({ audioBase64: 'A', lang: 'ta' }),
    /could not reach bhashini.*config/i,
  );
  assert.equal(attempts.length, 2);
});

test('bad credentials are never retried', async () => {
  const { fetcher, attempts } = flakyFetch([{ status: 401, body: { message: 'bad key' } }]);
  await assert.rejects(
    () => client(fetcher).transcribe({ audioBase64: 'A', lang: 'ta' }),
    /config.*401/i,
  );
  assert.equal(attempts.length, 1, 'retrying a rejected key cannot help');
});

test('a server fault is retried, since it may be momentary', async () => {
  const { fetcher, attempts } = flakyFetch([
    { status: 503, body: { message: 'unavailable' } },
    { body: configReply() },
    { body: computeReply('ok') },
  ]);
  assert.equal((await client(fetcher).transcribe({ audioBase64: 'A', lang: 'ta' })).text, 'ok');
  assert.equal(attempts.length, 3);
});

test('the cached pipeline config means a later call retries only the compute step', async () => {
  const { fetcher, attempts } = flakyFetch([
    { body: configReply() },
    { body: computeReply('one') },
    { throws: 'ENOTFOUND' },
    { body: computeReply('two') },
  ]);
  const c = client(fetcher);
  assert.equal((await c.transcribe({ audioBase64: 'A', lang: 'ta' })).text, 'one');
  assert.equal((await c.transcribe({ audioBase64: 'B', lang: 'ta' })).text, 'two');
  assert.deepEqual(attempts, ['config:200', 'compute:200', 'compute:throw', 'compute:200']);
});

test('retries can be switched off', async () => {
  const { fetcher, attempts } = flakyFetch([{ throws: 'UND_ERR_CONNECT_TIMEOUT' }]);
  await assert.rejects(() => client(fetcher, { retries: 0 }).transcribe({ audioBase64: 'A', lang: 'ta' }));
  assert.equal(attempts.length, 1);
});

test('it waits longer before each further attempt', async () => {
  const waits: number[] = [];
  const { fetcher } = flakyFetch([
    { throws: 'ENOTFOUND' }, { throws: 'ENOTFOUND' }, { body: configReply() }, { body: computeReply('x') },
  ]);
  await createBhashiniClient({
    credentials: CREDS, fetch: fetcher, retries: 2,
    sleep: async (ms) => { waits.push(ms); },
  }).transcribe({ audioBase64: 'A', lang: 'ta' });
  assert.equal(waits.length, 2);
  assert.ok(waits[1] > waits[0], `backoff should grow: ${waits.join(', ')}`);
});
