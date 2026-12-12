import assert from 'node:assert';
import test from 'node:test';
import { audioFormatOf, bestHearing, transcribeClip } from '../src/lib/transcribe-client.ts';

const clip = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm;codecs=opus' });

test('the recording format is named from its mime type', () => {
  assert.equal(audioFormatOf('audio/webm;codecs=opus'), 'webm');
  assert.equal(audioFormatOf('audio/mp4'), 'mp4');
  assert.equal(audioFormatOf('audio/ogg; codecs=opus'), 'ogg');
  assert.equal(audioFormatOf(''), 'webm');
});

test('a clip is sent to our own server and the transcript comes back', async () => {
  let sent: { url: string; body: Record<string, unknown> } | null = null;
  const text = await transcribeClip(clip, 'ta-IN', async (url, init) => {
    sent = { url: String(url), body: JSON.parse(String(init!.body)) };
    return Response.json({ text: 'full day' });
  });
  assert.equal(text, 'full day');
  assert.equal(sent!.url, '/api/transcribe');
  assert.deepEqual(sent!.body, { audio: 'AQID', lang: 'ta-IN', audioFormat: 'webm' });
});

test('code-mixed profiles ask the server for code-mix recognition', async () => {
  let body: Record<string, unknown> | null = null;
  const text = await transcribeClip(clip, 'hi-IN', async (_url, init) => {
    body = JSON.parse(String(init!.body));
    return Response.json({ text: 'aaj full day kaam kiya' });
  }, 6000, 'codemix');
  assert.equal(text, 'aaj full day kaam kiya');
  assert.equal(body!.lang, 'hi-IN');
  assert.equal(body!.mode, 'codemix');
});

test('an unconfigured, failing or unreachable server gives null, never an error', async () => {
  assert.equal(await transcribeClip(clip, 'ta-IN', async () => new Response('{}', { status: 503 })), null);
  assert.equal(await transcribeClip(clip, 'ta-IN', async () => { throw new Error('offline'); }), null);
  assert.equal(await transcribeClip(clip, 'ta-IN', async () => Response.json({ text: '  ' })), null);
});

test('a slow server is given up on, so the worker is not left waiting', async () => {
  const hang = (_: string | URL | Request, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(new Error('aborted'))));
  assert.equal(await transcribeClip(clip, 'ta-IN', hang, 20), null);
});

test('the server transcript wins, unless only the browser one can be understood', () => {
  assert.equal(bestHearing('full day today', 'full day to day'), 'full day today');
  assert.equal(bestHearing(null, 'full day'), 'full day');
  assert.equal(bestHearing('full day', undefined), 'full day');
  assert.equal(bestHearing('mumble mumble', 'full day today'), 'full day today');
  assert.equal(bestHearing(null, undefined), undefined);
});

test('the engine that heard the sentence is reported, so the screen can say who heard it', async () => {
  const { hearClip } = await import('../src/lib/transcribe-client.ts');
  const clip = new Blob(['x'], { type: 'audio/webm' });
  const heard = await hearClip(clip, 'ta-IN', async () => Response.json({ text: ' Murugan 300 ', engine: 'sarvam' }));
  assert.deepEqual(heard, { text: 'Murugan 300', engine: 'sarvam' });
  // An older server that sends no engine name is still believed, under a neutral name.
  assert.deepEqual(await hearClip(clip, 'ta-IN', async () => Response.json({ text: 'hi' })), { text: 'hi', engine: 'server' });
  assert.equal(await hearClip(clip, 'ta-IN', async () => Response.json({ text: '  ' })), null);
});
