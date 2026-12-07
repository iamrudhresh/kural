import assert from 'node:assert';
import test from 'node:test';
import { SARVAM_STT_URL, createSarvamClient, sarvamConfigured } from '../src/lib/sarvam.ts';

function fakeFetch(replies: Array<{ status?: number; body: unknown }>) {
  const calls: Array<{ url: string; headers: Record<string, string>; form: FormData }> = [];
  const fetcher = async (url: string | URL, init?: RequestInit) => {
    const next = replies.shift() || { status: 500, body: { error: 'no reply queued' } };
    calls.push({
      url: String(url),
      headers: (init?.headers || {}) as Record<string, string>,
      form: init?.body as FormData,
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

const ok = (transcript: string, language_code = 'ta-IN') => ({ request_id: 'r1', transcript, language_code });

test('transcribes audio and returns the transcript', async () => {
  const { fetcher } = fakeFetch([{ body: ok('innikku full day velai') }]);
  const client = createSarvamClient({ apiKey: 'k', fetch: fetcher });
  const r = await client.transcribe({ audioBase64: Buffer.from('fake audio').toString('base64'), lang: 'ta-IN' });
  assert.equal(r.text, 'innikku full day velai');
  assert.equal(r.engine, 'sarvam');
});

test('posts multipart form data to the speech-to-text endpoint', async () => {
  const { fetcher, calls } = fakeFetch([{ body: ok('x') }]);
  await createSarvamClient({ apiKey: 'k', fetch: fetcher })
    .transcribe({ audioBase64: Buffer.from('abc').toString('base64'), lang: 'ta-IN' });
  assert.equal(calls[0].url, SARVAM_STT_URL);
  assert.ok(calls[0].form instanceof FormData, 'body is FormData');
});

test('sends the key in the api-subscription-key header, with no Bearer prefix', async () => {
  const { fetcher, calls } = fakeFetch([{ body: ok('x') }]);
  await createSarvamClient({ apiKey: 'secret-key', fetch: fetcher })
    .transcribe({ audioBase64: Buffer.from('abc').toString('base64'), lang: 'ta-IN' });
  assert.equal(calls[0].headers['api-subscription-key'], 'secret-key');
  assert.equal(calls[0].headers.Authorization, undefined);
});

test('defaults to the current model and the transcribe mode', async () => {
  const { fetcher, calls } = fakeFetch([{ body: ok('x') }]);
  await createSarvamClient({ apiKey: 'k', fetch: fetcher })
    .transcribe({ audioBase64: Buffer.from('abc').toString('base64'), lang: 'ta-IN' });
  assert.equal(calls[0].form.get('model'), 'saaras:v4');
  assert.equal(calls[0].form.get('mode'), 'transcribe');
});

test('the code-mix mode can be chosen per request, for Tamil mixed with English', async () => {
  const { fetcher, calls } = fakeFetch([{ body: ok('x') }]);
  await createSarvamClient({ apiKey: 'k', fetch: fetcher })
    .transcribe({ audioBase64: Buffer.from('abc').toString('base64'), lang: 'ta-IN', mode: 'codemix' });
  assert.equal(calls[0].form.get('mode'), 'codemix');
});

test('an unknown mode is refused rather than sent to the API', async () => {
  const { fetcher, calls } = fakeFetch([{ body: ok('x') }]);
  const client = createSarvamClient({ apiKey: 'k', fetch: fetcher });
  await assert.rejects(
    () => client.transcribe({ audioBase64: 'AAAA', lang: 'ta-IN', mode: 'shouting' as never }),
    /mode/i,
  );
  assert.equal(calls.length, 0);
});

test('language tags Sarvam wants are passed through, and bare codes are completed', async () => {
  const { fetcher, calls } = fakeFetch([{ body: ok('x') }, { body: ok('y') }]);
  const client = createSarvamClient({ apiKey: 'k', fetch: fetcher });
  const audio = Buffer.from('abc').toString('base64');
  await client.transcribe({ audioBase64: audio, lang: 'hi-IN' });
  assert.equal(calls[0].form.get('language_code'), 'hi-IN');
  // the app elsewhere uses bare "ta"; Sarvam needs the region
  await client.transcribe({ audioBase64: audio, lang: 'ta' });
  assert.equal(calls[1].form.get('language_code'), 'ta-IN');
});

test('the audio is sent as a file with an extension matching its format', async () => {
  const { fetcher, calls } = fakeFetch([{ body: ok('x') }]);
  await createSarvamClient({ apiKey: 'k', fetch: fetcher })
    .transcribe({ audioBase64: Buffer.from('abc').toString('base64'), lang: 'ta-IN', audioFormat: 'flac' });
  const file = calls[0].form.get('file') as File;
  assert.ok(file, 'a file part was sent');
  assert.match(file.name, /\.flac$/);
  assert.equal(file.size, 3, 'the decoded bytes, not the base64 text');
});

test('the detected language is reported back when Sarvam returns one', async () => {
  const { fetcher } = fakeFetch([{ body: ok('vanakkam', 'ta-IN') }]);
  const r = await createSarvamClient({ apiKey: 'k', fetch: fetcher })
    .transcribe({ audioBase64: Buffer.from('abc').toString('base64'), lang: 'unknown' });
  assert.equal(r.languageCode, 'ta-IN');
});

test('exhausted credits are reported as such, not as a generic failure', async () => {
  const { fetcher } = fakeFetch([{ status: 402, body: { error: { message: 'insufficient quota', code: 'insufficient_quota_error' } } }]);
  const client = createSarvamClient({ apiKey: 'k', fetch: fetcher });
  await assert.rejects(
    () => client.transcribe({ audioBase64: 'AAAA', lang: 'ta-IN' }),
    /credit|quota/i,
  );
});

test('a rate limit is reported as such', async () => {
  const { fetcher } = fakeFetch([{ status: 429, body: { error: { message: 'too many requests' } } }]);
  const client = createSarvamClient({ apiKey: 'k', fetch: fetcher });
  await assert.rejects(() => client.transcribe({ audioBase64: 'AAAA', lang: 'ta-IN' }), /rate limit/i);
});

test('a response with no transcript is reported, never returned as empty text', async () => {
  const { fetcher } = fakeFetch([{ body: { request_id: 'r' } }]);
  const client = createSarvamClient({ apiKey: 'k', fetch: fetcher });
  await assert.rejects(() => client.transcribe({ audioBase64: 'AAAA', lang: 'ta-IN' }), /no transcript/i);
});

test('a missing key fails before any network call', async () => {
  const { fetcher, calls } = fakeFetch([]);
  const client = createSarvamClient({ apiKey: '', fetch: fetcher });
  await assert.rejects(() => client.transcribe({ audioBase64: 'AAAA', lang: 'ta-IN' }), /not configured/i);
  assert.equal(calls.length, 0);
});

test('configuration is read from the environment', () => {
  const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;
  assert.equal(sarvamConfigured(env({ SARVAM_API_KEY: 'abc' })), true);
  assert.equal(sarvamConfigured(env({})), false);
  assert.equal(sarvamConfigured(env({ SARVAM_API_KEY: '' })), false);
});

// ---------- Retrying a cold or dropped connection ----------
// Node's fetch gives up on a TCP connect after 10 seconds and that limit cannot
// be raised without pulling in undici. A cold DNS lookup on a strange network
// can exceed it, so the first call of a demo is the one most likely to fail.

/** A fetch that can throw network errors as well as return replies. */
function flakyFetch(steps: Array<{ throws?: string; status?: number; body?: unknown }>) {
  const attempts: string[] = [];
  const fetcher = async (url: string | URL) => {
    const next = steps.shift();
    if (!next) throw new Error('unexpected extra attempt');
    attempts.push(next.throws ? `throw:${next.throws}` : `http:${next.status || 200}`);
    if (next.throws) {
      const err = new TypeError('fetch failed');
      (err as Error & { cause?: unknown }).cause = { code: next.throws };
      throw err;
    }
    return {
      ok: (next.status || 200) < 400,
      status: next.status || 200,
      json: async () => next.body ?? { transcript: 'ok' },
      text: async () => JSON.stringify(next.body ?? {}),
    } as Response;
  };
  return { fetcher, attempts };
}

const audio = Buffer.from('abc').toString('base64');
const noWait = async () => {};

test('a failed connection is retried, and the second attempt is used', async () => {
  const { fetcher, attempts } = flakyFetch([
    { throws: 'UND_ERR_CONNECT_TIMEOUT' },
    { status: 200, body: { transcript: 'innikku full day velai' } },
  ]);
  const client = createSarvamClient({ apiKey: 'k', fetch: fetcher, sleep: noWait });
  const r = await client.transcribe({ audioBase64: audio, lang: 'ta-IN' });
  assert.equal(r.text, 'innikku full day velai');
  assert.deepEqual(attempts, ['throw:UND_ERR_CONNECT_TIMEOUT', 'http:200']);
});

test('it keeps trying up to the configured number of attempts', async () => {
  const { fetcher, attempts } = flakyFetch([
    { throws: 'ENOTFOUND' }, { throws: 'ENOTFOUND' }, { status: 200, body: { transcript: 'done' } },
  ]);
  const client = createSarvamClient({ apiKey: 'k', fetch: fetcher, retries: 2, sleep: noWait });
  assert.equal((await client.transcribe({ audioBase64: audio, lang: 'ta-IN' })).text, 'done');
  assert.equal(attempts.length, 3);
});

test('when every attempt fails the error says the connection never opened', async () => {
  const { fetcher, attempts } = flakyFetch([
    { throws: 'UND_ERR_CONNECT_TIMEOUT' }, { throws: 'UND_ERR_CONNECT_TIMEOUT' },
  ]);
  const client = createSarvamClient({ apiKey: 'k', fetch: fetcher, retries: 1, sleep: noWait });
  await assert.rejects(
    () => client.transcribe({ audioBase64: audio, lang: 'ta-IN' }),
    /could not reach sarvam/i,
  );
  assert.equal(attempts.length, 2, 'tried twice, then gave up');
});

test('a bad key is never retried, because retrying cannot help', async () => {
  const { fetcher, attempts } = flakyFetch([
    { status: 403, body: { error: { message: 'Invalid credentials' } } },
  ]);
  const client = createSarvamClient({ apiKey: 'k', fetch: fetcher, sleep: noWait });
  await assert.rejects(() => client.transcribe({ audioBase64: audio, lang: 'ta-IN' }), /key/i);
  assert.equal(attempts.length, 1);
});

test('exhausted credits are never retried', async () => {
  const { fetcher, attempts } = flakyFetch([{ status: 402, body: { error: { message: 'no quota' } } }]);
  const client = createSarvamClient({ apiKey: 'k', fetch: fetcher, sleep: noWait });
  await assert.rejects(() => client.transcribe({ audioBase64: audio, lang: 'ta-IN' }), /credit|quota/i);
  assert.equal(attempts.length, 1, 'retrying would just burn time');
});

test('a server fault is retried, since it may be momentary', async () => {
  const { fetcher, attempts } = flakyFetch([
    { status: 503, body: { error: { message: 'unavailable' } } },
    { status: 200, body: { transcript: 'recovered' } },
  ]);
  const client = createSarvamClient({ apiKey: 'k', fetch: fetcher, sleep: noWait });
  assert.equal((await client.transcribe({ audioBase64: audio, lang: 'ta-IN' })).text, 'recovered');
  assert.equal(attempts.length, 2);
});

test('retries can be switched off', async () => {
  const { fetcher, attempts } = flakyFetch([{ throws: 'UND_ERR_CONNECT_TIMEOUT' }]);
  const client = createSarvamClient({ apiKey: 'k', fetch: fetcher, retries: 0, sleep: noWait });
  await assert.rejects(() => client.transcribe({ audioBase64: audio, lang: 'ta-IN' }));
  assert.equal(attempts.length, 1);
});

test('it waits longer before each further attempt', async () => {
  const waits: number[] = [];
  const { fetcher } = flakyFetch([
    { throws: 'ENOTFOUND' }, { throws: 'ENOTFOUND' }, { status: 200, body: { transcript: 'x' } },
  ]);
  const client = createSarvamClient({
    apiKey: 'k', fetch: fetcher, retries: 2,
    sleep: async (ms) => { waits.push(ms); },
  });
  await client.transcribe({ audioBase64: audio, lang: 'ta-IN' });
  assert.equal(waits.length, 2);
  assert.ok(waits[1] > waits[0], `backoff should grow: ${waits.join(', ')}`);
});
