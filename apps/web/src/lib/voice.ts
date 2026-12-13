// Voice in and out.
// When the server can recognise speech (Sarvam), the app records by itself and
// stops on its own silence detection or a second tap; the browser's recognition
// is not started, because on Android it takes the microphone and ends at once,
// leaving an empty clip. Without server recognition the browser's own is used.
// Listening: the browser's speech recognition (Chrome supports locale-specific input, no key needed),
// while the same microphone is recorded so the worker's own voice is kept as evidence.
// Speaking: the browser's text-to-speech; if no Tamil/Hindi voice is installed, text only.

import { bestHearing, hearClip } from './transcribe-client.ts';

export interface ListenResult {
  transcript?: string;
  /** 'no-speech', 'not-allowed', 'unsupported', 'network', or null when heard. */
  error: string | null;
  audio?: Blob | null;
  /** Who produced the transcript: the server's engine ('sarvam', 'bhashini') or 'browser'. */
  heardBy?: string;
}

export interface Voice {
  canListen(): boolean;
  /** The microphone can be recorded, so a server engine can hear it even without browser recognition. */
  canRecord(): boolean;
  listen(lang: string, mode?: 'codemix'): Promise<ListenResult>;
  /** End the current listen now (a second tap on the mic). */
  stop?(): void;
  recordClip(seconds: number): Promise<Blob | null>;
  speak(text: string, lang: string): Promise<boolean>;
  play(blob: Blob | null): void;
}

// The parts of the Web Speech API used here (not in TypeScript's standard DOM types).
interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
}

function recognitionClass(): (new () => Recognition) | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as Record<string, new () => Recognition>;
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}

const canRecord = () => typeof window !== 'undefined' && Boolean(navigator.mediaDevices && window.MediaRecorder);

function toBlob(chunks: Blob[], recorder: MediaRecorder | null) {
  return chunks.length ? new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' }) : null;
}

// ---------- Recording with our own end-of-speech detection ----------

let stopCurrent: (() => void) | null = null;
function stop() { stopCurrent?.(); }

let sttCheck: Promise<boolean> | null = null;
/** Does this server recognise speech? Asked once; a failed check means use the browser. */
function serverHears(): Promise<boolean> {
  sttCheck ??= fetch('/api/config', { signal: AbortSignal.timeout(4000) })
    .then((r) => r.json())
    .then((c: { stt?: unknown }) => typeof c.stt === 'string' && c.stt !== 'none' && c.stt !== '')
    .catch(() => { sttCheck = null; return false; });
  return sttCheck;
}

const SILENCE_MS = 1300; // this long quiet after speech ends the sentence
const NO_SPEECH_MS = 8000; // nothing said at all
const MAX_MS = 15000; // one sentence, however long

async function listenRecorded(lang: string, mode?: 'codemix'): Promise<ListenResult | null> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (e) {
    if ((e as Error).name === 'NotAllowedError') return { error: 'not-allowed' };
    return null;
  }
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };

  // Loudness, to hear when the sentence ends. Without it, the time limits and the second tap still end it.
  let ctx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
  } catch {
    analyser = null;
  }

  recorder.start(250);
  const started = performance.now();
  await new Promise<void>((resolve) => {
    const samples = new Float32Array(1024);
    let floor = 0.004;
    let ticks = 0;
    let spoke = false;
    let lastLoud = started;
    const end = () => { clearInterval(timer); stopCurrent = null; resolve(); };
    const timer = setInterval(() => {
      const now = performance.now();
      if (analyser) {
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (const v of samples) sum += v * v;
        const rms = Math.sqrt(sum / samples.length);
        // The first 300 ms tell us how loud the room is.
        if (ticks++ < 3) floor = Math.max(floor, rms);
        else if (rms > Math.max(0.012, floor * 2.5)) { spoke = true; lastLoud = now; }
      }
      const elapsed = now - started;
      if ((spoke && now - lastLoud > SILENCE_MS) || (!spoke && analyser && elapsed > NO_SPEECH_MS) || elapsed > MAX_MS) end();
    }, 100);
    stopCurrent = end;
  });

  await new Promise<void>((resolve) => {
    if (recorder.state === 'inactive') return resolve();
    recorder.onstop = () => resolve();
    recorder.stop();
  });
  stream.getTracks().forEach((t) => t.stop());
  void ctx?.close().catch(() => {});

  const audio = toBlob(chunks, recorder);
  if (!audio) return { error: 'no-speech', audio: null };
  // Plain English mode still lets Sarvam detect the language: a Tamil speaker on an English
  // screen is otherwise romanised ("muzhunaal velai") instead of written in Tamil.
  const server = await hearClip(audio, lang === 'en-IN' ? 'unknown' : lang, fetch, 15000, mode);
  if (server) return { transcript: server.text, error: null, audio, heardBy: server.engine };
  return { error: typeof navigator !== 'undefined' && navigator.onLine === false ? 'network' : 'no-speech', audio };
}

/** Listen once and return what was heard together with the recording. */
async function listen(lang: string, mode?: 'codemix'): Promise<ListenResult> {
  unlockAudio(); // still inside the tap that started listening
  if (canRecord() && (await serverHears())) {
    const recorded = await listenRecorded(lang, mode);
    if (recorded) return recorded;
  }
  return listenBrowser(lang, mode);
}

/** The browser's recognition, recording the same microphone as evidence. */
async function listenBrowser(lang: string, mode?: 'codemix'): Promise<ListenResult> {
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  const chunks: Blob[] = [];

  if (canRecord()) {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      recorder.start();
    } catch (e) {
      if ((e as Error).name === 'NotAllowedError') return { error: 'not-allowed' };
    }
  }

  return new Promise((resolve) => {
    const finish = (result: ListenResult) => {
      const done = async () => {
        stream?.getTracks().forEach((t) => t.stop());
        const audio = toBlob(chunks, recorder);
        const server = audio ? await hearClip(audio, lang, fetch, 6000, mode) : null;
        const transcript = bestHearing(server?.text ?? null, result.transcript);
        const heardBy = transcript && server && transcript === server.text ? server.engine : 'browser';
        resolve(transcript ? { transcript, error: null, audio, heardBy } : { ...result, audio });
      };
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = done;
        recorder.stop();
      } else done();
    };

    const Speech = recognitionClass();
    if (!Speech) {
      // No recognition: record 5 seconds so the audio can still be kept.
      setTimeout(() => finish({ error: 'unsupported' }), 5000);
      return;
    }

    const rec = new Speech();
    stopCurrent = () => { stopCurrent = null; try { (rec as unknown as { stop(): void }).stop(); } catch { /* already ended */ } };
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    rec.continuous = false; // stops by itself after a pause in speech
    let heard: string | undefined;
    let error: string | undefined;
    rec.onresult = (e) => { heard = e.results[0][0].transcript; };
    rec.onerror = (e) => { error = e.error; };
    rec.onend = () => finish(heard ? { transcript: heard, error: null } : { error: error || 'no-speech' });
    try {
      rec.start();
    } catch {
      finish({ error: 'no-speech' });
    }
  });
}

/** Record without recognition, for the maistry's confirmation (any language). */
async function recordClip(seconds: number): Promise<Blob | null> {
  if (!canRecord()) return null;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return await new Promise((resolve) => {
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        resolve(toBlob(chunks, recorder));
      };
      recorder.start();
      setTimeout(() => { if (recorder.state !== 'inactive') recorder.stop(); }, seconds * 1000);
    });
  } catch {
    return null;
  }
}

// One reply at a time: a new reply stops the one still playing.
let playing: HTMLAudioElement | null = null;
let serverVoice = true; // turned off after the server says it has no voice, to stop asking

/** Speak through the server's Indian-language voice (Sarvam Bulbul). False if unavailable. */
// One audio element, started inside the worker's tap, so later replies are allowed to play.
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let shared: HTMLAudioElement | null = null;
function player(): HTMLAudioElement {
  shared ??= new Audio();
  return shared;
}
/** Call inside a tap. */
function unlockAudio() {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
  try {
    const el = player();
    if (el.src && !el.paused) return;
    el.src = SILENT;
    void el.play().catch(() => {});
    window.speechSynthesis?.speak(new SpeechSynthesisUtterance(''));
  } catch { /* nothing to unlock */ }
}

async function speakServer(text: string, lang: string): Promise<boolean> {
  if (!serverVoice || typeof window === 'undefined' || typeof Audio === 'undefined') return false;
  try {
    const res = await fetch('/api/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lang }),
      signal: AbortSignal.timeout(9000),
    });
    if (res.status === 503) serverVoice = false;
    if (!res.ok) return false;
    const { audio } = (await res.json()) as { audio?: string };
    if (!audio) return false;
    playing?.pause();
    window.speechSynthesis?.cancel();
    // Reuse the element unlocked by the tap: phones refuse to start a new one after a network wait.
    const el = player();
    el.src = `data:audio/wav;base64,${audio}`;
    playing = el;
    return await new Promise<boolean>((resolve) => {
      el.onended = () => resolve(true);
      el.onerror = () => resolve(false);
      el.play().catch(() => resolve(false));
      setTimeout(() => resolve(true), 20000); // never hang the flow
    });
  } catch {
    return false;
  }
}

/** Speak a reply: an Indian voice from the server first, then the browser's own voice. */
async function speak(text: string, lang: string): Promise<boolean> {
  if (await speakServer(text, lang)) return true;
  return speakBrowser(text, lang);
}

/** Speak with the browser's voice. Resolves when finished, or at once if no voice is available. */
function speakBrowser(text: string, lang: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return resolve(false);
    const prefix = lang.slice(0, 2);
    const voices = speechSynthesis.getVoices();
    const voice = voices.find((v) => v.lang === lang) || voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (!voice) return resolve(false);
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.voice = voice;
    u.rate = 0.95;
    u.onend = () => resolve(true);
    u.onerror = () => resolve(false);
    speechSynthesis.speak(u);
    setTimeout(() => resolve(true), 15000); // never hang the flow
  });
}

function play(blob: Blob | null) {
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.onended = () => URL.revokeObjectURL(url);
  void audio.play();
}

export const browserVoice: Voice = {
  // Either recognition works here: the browser's, or recording sent to the server.
  canListen: () => Boolean(recognitionClass()) || canRecord(),
  canRecord,
  listen,
  stop,
  recordClip,
  speak,
  play,
};

// Ask the browser to load its voices early, so the first reply can be spoken.
if (typeof window !== 'undefined') {
  window.speechSynthesis?.getVoices();
  // Any first tap (Yes, No, the example) also unlocks spoken replies.
  window.addEventListener('pointerdown', unlockAudio, { once: true, capture: true });
}
