// Which speech-to-text engine the server uses, if any.
//
// None configured is a normal state, not an error: the app falls back to the
// browser's own speech recognition, which needs no key.

import { bhashiniConfigured, bhashiniFromEnv } from './bhashini.ts';
import { sarvamConfigured, sarvamFromEnv } from './sarvam.ts';

export type Engine = 'sarvam' | 'bhashini';

/**
 * Sarvam first when both are available: its free credits are granted on signup
 * and its quota is visible, whereas Bhashini access depends on an approved
 * event registration. Override with STT_ENGINE.
 */
export function chooseEngine(env: NodeJS.ProcessEnv = process.env): Engine | null {
  const available: Engine[] = [];
  if (sarvamConfigured(env)) available.push('sarvam');
  if (bhashiniConfigured(env)) available.push('bhashini');
  if (!available.length) return null;

  const asked = (env.STT_ENGINE || '').trim().toLowerCase() as Engine;
  if (asked && available.includes(asked)) return asked;
  return available[0];
}

export function sttAvailable(env: NodeJS.ProcessEnv = process.env): boolean {
  return chooseEngine(env) !== null;
}

export interface Transcription {
  text: string;
  engine: string;
  detail: string | null;
}

/** Transcribe with whichever engine is configured. */
export async function transcribe(
  req: { audioBase64: string; lang: string; audioFormat?: string; samplingRate?: number; mode?: string },
  env: NodeJS.ProcessEnv = process.env,
): Promise<Transcription> {
  const engine = chooseEngine(env);
  if (!engine) throw new Error('No speech-to-text engine is configured');

  if (engine === 'sarvam') {
    const r = await sarvamFromEnv(env).transcribe({
      audioBase64: req.audioBase64,
      lang: req.lang,
      audioFormat: req.audioFormat,
      mode: req.mode as never,
    });
    return { text: r.text, engine: 'sarvam', detail: r.languageCode };
  }

  const r = await bhashiniFromEnv(env).transcribe({
    audioBase64: req.audioBase64,
    lang: req.lang,
    audioFormat: req.audioFormat,
    samplingRate: req.samplingRate,
  });
  return { text: r.text, engine: 'bhashini', detail: r.serviceId };
}
