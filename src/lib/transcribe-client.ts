// The phone's side of /api/transcribe: Indian-language speech recognition on
// our server, with the browser's own recognition as the fallback.
//
// Nothing here may throw or hang. A worker on a bad connection still has to be
// able to record a day.

import { parse } from '@kural/core';

type Fetcher = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;

export function audioFormatOf(type: string): string {
  return type.split(';')[0].split('/')[1]?.trim() || 'webm';
}

function base64(bytes: Uint8Array) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

/** What the server heard, or null when it could not say for any reason. */
export async function transcribeClip(
  audio: Blob,
  lang: string,
  fetcher: Fetcher = fetch,
  timeoutMs = 6000,
  mode?: 'codemix',
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetcher('/api/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio: base64(new Uint8Array(await audio.arrayBuffer())),
        lang,
        ...(mode ? { mode } : {}),
        audioFormat: audioFormatOf(audio.type),
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const { text } = (await res.json()) as { text?: unknown };
    return typeof text === 'string' && text.trim() ? text.trim() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Prefer the server, unless only the browser's version makes sense. Either way
 *  the sentence is read back before anything is saved. */
export function bestHearing(server: string | null, browser: string | undefined): string | undefined {
  if (!server) return browser;
  if (browser && parse(server).intent === 'unknown' && parse(browser).intent !== 'unknown') return browser;
  return server;
}
