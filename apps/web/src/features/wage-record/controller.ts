// The voice flow. Every spoken entry is read back and confirmed before it is saved.
// Nothing is ever erased: a corrected entry is marked "replaced" and kept as evidence.
// Plain TypeScript with the browser passed in, so the whole flow can be tested.

import { buildDemo } from '../../lib/demo.ts';
import { buildBundle, checkBundle, clipIdFor, fromBase64, readBundle, type Bundle } from '../../lib/bundle.ts';
import { I18N, LABELS, type LabelKey } from '@kural/core';
import { checkSpokenRate, totals } from '@kural/core';
import { emptyData, type Store } from '../../lib/store.ts';
import type { AppData, Entry, Job, Lang, Place, SpeechMode, Understanding } from '@kural/core';
import type { ListenResult, Voice } from '../../lib/voice.ts';
import type { Sealer } from '../../lib/sealer.ts';
import type { AnchorResult } from '../../lib/anchor.ts';
import {
  decodeAnswer, keyIdOf, seal, verifyChain, verifyCountersignature,
  type Anchor, type ChainVerdict, type Sealed, type SignRole, type SignVerdict,
} from '@kural/evidence';
import type { Attested, Challenge, StartResult } from '../../lib/attest-client.ts';

export type Mode = 'idle' | 'listening' | 'confirm' | 'askDay' | 'maistry';
export type View = 'lang' | 'home' | 'statement';

export interface ConfirmView {
  fields: [string, string][];
  warning: string;
}

export interface Fallback {
  day: number | null;
  ot: number;
  advance: string;
}

/** Binding the maistry's number to the terms. Two steps, so the state has two
 *  shapes: before a code has been asked for, and while one is outstanding. */
export interface OtpView {
  jobId: string;
  phone: string;
  step: 'phone' | 'code';
  challenge: Challenge | null;
  /** Shown on screen only when there is no SMS gateway to send it through. */
  demoCode: string | null;
  delivery: 'sms' | 'screen' | null;
  busy: boolean;
  error: string | null;
}

/** Waiting for a second phone to sign the terms and show its answer. */
export interface CountersignView {
  jobId: string;
  role: SignRole;
  error: string | null;
  done: SignVerdict | null;
}

export interface FlowState {
  view: View;
  data: AppData;
  mode: Mode;
  status: 'tap' | 'listening' | 'thinking';
  heard: string;
  reply: string;
  confirm: ConfirmView | null;
  maistry: { jobId: string; secondsLeft: number | null } | null;
  otp: OtpView | null;
  countersign: CountersignView | null;
  fallback: Fallback | null;
  typeOpen: boolean;
  speechNotice: boolean;
  todayDismissed: boolean;
}

export interface Deps {
  voice: Voice;
  store: Store;
  parse: (body: Record<string, unknown>) => Promise<Understanding>;
  place: () => Promise<Place | null>;
  /** Words in a recorded clip, or null when they could not be read. */
  transcribe: (audio: Blob, lang: string) => Promise<string | null>;
  now: () => number;
  /** The device's signing key, or null when this browser cannot hold one.
   *  Null means entries are still saved, just unsealed. */
  sealer: () => Promise<Sealer | null>;
  /** Ask our own server to vouch that the maistry holds a number. Injected so
   *  the flow is testable without a network, and so the weaker trust model
   *  stays visible at the edge of the controller rather than buried in it. */
  attest: {
    terms: (job: Job) => Promise<string>;
    start: (phone: string, bind: string) => Promise<StartResult>;
    verify: (challenge: Challenge, code: string) => Promise<Attested>;
  };
  /** Ask a third party to date the chain head. Never blocks a save. */
  anchor: (
    chain: readonly Sealed[],
    anchors: readonly Anchor[],
    now: number,
  ) => Promise<AnchorResult>;
}

type Spoken = Pick<Understanding, 'day' | 'overtime_hours' | 'advance'> & Partial<Understanding>;

type Pending =
  | { kind: 'job' | 'entry' | 'payment'; data: Spoken; audio: Blob | null; transcript: string }
  | { kind: 'undo'; entryId: string };

export const rupees = (n: number) => '₹' + Math.round(n || 0).toLocaleString('en-IN');

/** The maistry in the built-in example. Marks data that is safe to tamper with. */
const DEMO_MAISTRY = 'Murugan';

export const initialState: FlowState = {
  view: 'lang', data: emptyData(), mode: 'idle', status: 'tap', heard: '', reply: '', confirm: null,
  maistry: null, otp: null, countersign: null, fallback: null, typeOpen: false, speechNotice: false, todayDismissed: false,
};

export function createFlow(deps: Deps) {
  const { voice, store } = deps;
  let state: FlowState = initialState;
  const listeners = new Set<() => void>();

  let pending: Pending | null = null;
  let failCount = 0; // unheard or not understood in a row
  let noCount = 0; // "no" answers to read-backs
  let lastHeard: Understanding | null = null; // used to pre-fill the buttons
  let typed = false; // last input came from the keyboard, so don't auto-listen

  function set(patch: Partial<FlowState>) {
    state = { ...state, ...patch };
    listeners.forEach((fn) => fn());
  }

  const lang = (): Lang => state.data.lang || 'ta';
  const T = () => I18N[lang()];
  const plain = (key: LabelKey) => LABELS[key][lang() === 'ta' ? 0 : lang() === 'hi' ? 1 : 2];
  const speechMode = (): SpeechMode => state.data.speechMode || (lang() === 'hi' ? 'hi' : lang() === 'en' ? 'en' : 'ta');
  const spokenLanguage = (): 'ta' | 'hi' | 'en' => speechMode().startsWith('ta') ? 'ta' : speechMode().startsWith('hi') ? 'hi' : 'en';
  const speechProfile = () => {
    const mode = speechMode();
    return { lang: mode.startsWith('ta') ? 'ta-IN' : mode.startsWith('hi') ? 'hi-IN' : 'en-IN', mode: mode.endsWith('-en') ? 'codemix' as const : undefined };
  };
  const activeJob = () => state.data.jobs.find((j) => j.id === state.data.activeJobId) || null;
  const totalsFor = (job: Job) => totals(job, state.data.entries);

  /** Save to the phone and refresh the screen. */
  function persist(patch: Partial<AppData> = {}) {
    const data = { ...state.data, ...patch };
    store.save(data);
    set({ data });
  }
  /**
   * Add an entry, sealing and signing it onto the chain in the same save.
   *
   * One persist() call, so the entry and the record that covers it reach
   * storage together. A crash between them would leave an entry with a `seq`
   * pointing at nothing.
   */
  async function addSealedEntry(
    entry: Entry,
    spoken: { transcript: string; lang: Lang; audioSha256: string | null },
  ) {
    const sealer = await deps.sealer();
    if (!sealer) {
      // No key on this device. The wage record still matters more than the seal.
      persist({ entries: [...state.data.entries, entry] });
      return;
    }

    const chain = state.data.chain ?? [];
    const record = await seal(
      chain,
      {
        type: 'entry',
        payload: {
          entryId: entry.id,
          jobId: entry.jobId,
          day: entry.day,
          overtime_hours: entry.overtime_hours ?? 0,
          advance: entry.advance ?? 0,
        },
        transcript: spoken.transcript || null,
        lang: spoken.lang,
        audioSha256: spoken.audioSha256,
        at: new Date(entry.at).toISOString(),
      },
      sealer,
    );

    persist({
      entries: [...state.data.entries, { ...entry, seq: record.seq }],
      chain: [...chain, record],
      keys: { ...state.data.keys, [sealer.keyId]: sealer.publicKey },
    });

    void anchorLater();
  }

  /**
   * Save a new job, sealing the terms it was agreed on onto the chain.
   *
   * The rate is the point. Every rupee on the statement is days x rate, so a
   * rate held only in localStorage is a number anybody can rewrite while the
   * seal still reads intact. Sealing it makes the terms as tamper-evident as
   * the days they price.
   *
   * If a rate-edit path is ever added, it must call this again to APPEND a new
   * sealed record. Never edit a sealed record: its hash cannot be rewritten
   * without breaking every link after it.
   */
  async function addSealedJob(job: Job, spoken: { transcript: string; lang: Lang; audioSha256: string | null }) {
    const sealer = await deps.sealer();
    if (!sealer) {
      // No key on this device. The job still has to save - an unsealed wage
      // record is worth more than no wage record - and checkJobTerms() will
      // report it as 'unsealed' rather than pretend it was covered.
      persist({ jobs: [...state.data.jobs, job], activeJobId: job.id });
      return;
    }

    const chain = state.data.chain ?? [];
    const record = await seal(
      chain,
      {
        type: 'job',
        payload: { jobId: job.id, maistry: job.maistry, site: job.site, rate: job.rate },
        transcript: spoken.transcript || null,
        lang: spoken.lang,
        audioSha256: spoken.audioSha256,
        at: new Date(job.createdAt).toISOString(),
      },
      sealer,
    );

    persist({
      jobs: [...state.data.jobs, job],
      activeJobId: job.id,
      chain: [...chain, record],
      keys: { ...state.data.keys, [sealer.keyId]: sealer.publicKey },
    });

    void anchorLater();
  }

  /**
   * Date the chain head, after the fact and without waiting.
   *
   * Deliberately not awaited by any save path. A worker standing on a site
   * with one bar of signal must not watch a spinner because a certificate
   * authority in another country is slow, and the record is already safe on
   * the phone by the time this runs.
   */
  async function anchorLater() {
    const chain = state.data.chain ?? [];
    const anchors = state.data.anchors ?? [];
    const { anchor } = await deps.anchor(chain, anchors, deps.now());
    if (anchor) persist({ anchors: [...anchors, anchor] });
  }

  /** Seal a statement about the record (not a wage fact) onto the chain. */
  async function sealNote(payload: Record<string, unknown>, change: Partial<AppData> = {}): Promise<boolean> {
    const sealer = await deps.sealer();
    if (!sealer) return false;
    const chain = state.data.chain ?? [];
    const record = await seal(
      chain,
      { type: 'attestation', payload: payload as Sealed['payload'], transcript: null, lang: lang(), audioSha256: null, at: new Date(deps.now()).toISOString() },
      sealer,
    );
    // One save, so the note and what it describes cannot be left half done.
    persist({ ...change, chain: [...chain, record], keys: { ...state.data.keys, [sealer.keyId]: sealer.publicKey } });
    void anchorLater();
    return true;
  }

  /** Mark an entry wrong. It is kept, and the fact that the worker withdrew it is
   *  sealed, so hiding a day by editing storage still shows. */
  async function withdraw(entryId: string): Promise<boolean> {
    const entry = state.data.entries.find((e) => e.id === entryId);
    if (!entry || entry.status === 'replaced') return false;
    const entries = state.data.entries.map((e) => (e.id === entryId ? { ...e, status: 'replaced' as const } : e));
    if (await sealNote({ by: 'worker', kind: 'withdraw', entryId, jobId: entry.jobId }, { entries })) return true;
    // A sealed entry removed without its note would read as hidden, so leave it.
    if (entry.seq !== undefined) return false;
    persist({ entries });
    return true;
  }
  const updateEntry = (id: string, patch: Partial<Entry>) =>
    persist({ entries: state.data.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  const updateJob = (id: string, patch: Partial<Job>) =>
    persist({ jobs: state.data.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)) });

  /** How a saved entry reads in the history. It never says "today". */
  function describeEntry(e: Pick<Entry, 'day' | 'overtime_hours' | 'advance'>) {
    if (e.day === null && !e.overtime_hours && e.advance) return `${rupees(e.advance)} ${plain('adv')}`;
    return T().entryParts(e, e.day === null ? '' : T().day[e.day], false) || '—';
  }

  // Shows the reply on screen and speaks it. Screen text is always shown,
  // so the app still works on phones with no Tamil/Hindi voice installed.
  async function say(text: string) {
    set({ reply: text });
    await voice.speak(text, T().speechLang);
  }

  // After a question, listen straight away, but only if the worker is using voice.
  function autoListen() {
    if (voice.canListen() && !typed) void micTap();
  }

  // ---------- Listening ----------
  async function micTap() {
    // A second tap while listening ends the sentence now.
    if (state.mode === 'listening') return voice.stop?.();
    if (state.mode === 'maistry') return;
    if (!voice.canListen()) return set({ speechNotice: true, typeOpen: true });
    typed = false;
    const before: Mode = state.mode;
    set({ mode: 'listening', status: 'listening' });
    const profile = speechProfile();
    const r = await voice.listen(profile.lang, profile.mode);
    // The worker may have pressed Yes or No while we were listening.
    if (before === 'confirm' && !pending) return set({ mode: 'idle', status: 'tap' });
    set({ mode: before, status: 'tap' });
    if (r.error) return onNotHeard(r);
    set({ heard: r.transcript || '' });
    await handleText(r.transcript || '', r.audio || null);
  }

  async function onNotHeard(r: ListenResult) {
    if (r.error === 'not-allowed') return say(T().micDenied);
    failCount++;
    await keepUnclearAudio(r.audio || null);
    if (failCount >= 2) return openFallback(T().useButtons);
    await say(T().notHeard);
  }

  // Audio that could not be understood is still kept, marked "to be checked".
  async function keepUnclearAudio(audio: Blob | null) {
    const job = activeJob();
    if (!audio || !job) return;
    const id = store.id();
    const audioSha256 = await store.putClip(id, audio);
    await addSealedEntry(
      { id, jobId: job.id, at: deps.now(), day: null, overtime_hours: 0, advance: 0, transcript: '', status: 'to_check', hasAudio: !!audioSha256, audioSha256 },
      { transcript: '', lang: spokenLanguage(), audioSha256 },
    );
  }

  async function handleText(text: string, audio: Blob | null = null): Promise<void> {
    set({ status: 'thinking' });
    const job = activeJob();
    let r: Understanding;
    try {
      r = await deps.parse({
        text,
        lang: spokenLanguage(),
        maistries: state.data.jobs.map((j) => j.maistry).filter(Boolean),
        job: job ? { rate: job.rate } : null,
        due: job ? totalsFor(job).due : undefined,
      });
    } catch {
      set({ status: 'tap' });
      return say(T().notUnderstood);
    }
    set({ status: 'tap' });
    lastHeard = r;

    // Answering a read-back
    if (state.mode === 'confirm') {
      if (r.intent === 'yes') return commit();
      if (r.intent === 'no') return onNo();
      if (['new_job', 'daily_entry', 'payment'].includes(r.intent)) {
        set({ mode: 'idle' });
        return handleText(text, audio);
      }
      await say(T().isRight);
      return autoListen();
    }

    // Answering "Full day or half day?"
    if (state.mode === 'askDay' && pending && pending.kind !== 'undo') {
      if (r.day !== null && r.day !== undefined) {
        pending.data = { ...pending.data, day: r.day };
        return readBack();
      }
      return say(T().askDay);
    }

    switch (r.intent) {
      case 'new_job':
        failCount = 0;
        pending = { kind: 'job', data: r, audio, transcript: text };
        return readBack();
      case 'daily_entry':
      case 'payment':
        failCount = 0;
        if (!activeJob()) return say(T().noJob);
        pending = { kind: r.intent === 'payment' ? 'payment' : 'entry', data: r, audio, transcript: text };
        if (r.intent === 'daily_entry' && r.day === null) {
          set({ mode: 'askDay' });
          await say(T().askDay);
          return autoListen();
        }
        return readBack();
      case 'balance':
        return answerBalance(r);
      case 'statement':
        return openStatement(true);
      case 'undo':
        return askUndo();
      case 'yes':
      case 'no':
        return say(T().notUnderstood);
      default:
        failCount++;
        // Put what was heard in the type box, so one word can be fixed instead of saying it all again.
        if (audio) set({ typeOpen: true });
        await keepUnclearAudio(audio);
        if (failCount >= 2) return openFallback(T().useButtons);
        return say(T().notUnderstood);
    }
  }

  // ---------- Read back, then confirm ----------
  async function readBack() {
    if (!pending || pending.kind === 'undo') return;
    const t = T();
    const d = pending.data;
    let text: string;
    let fields: [string, string][];
    if (pending.kind === 'job') {
      const job = { maistry: d.maistry ?? null, site: d.site ?? null, rate: d.rate ?? null };
      text = t.confirmJob(job);
      fields = [[plain('maistryConfirm').split(' ')[0], job.maistry || '?'], [plain('site'), job.site || '—'], [plain('wage'), job.rate ? rupees(job.rate) : '?']];
    } else if (pending.kind === 'payment') {
      text = t.confirmPayment(activeJob()?.maistry || '?', d.advance);
      fields = [[plain('adv'), rupees(d.advance)]];
    } else {
      const dayText = d.day === null ? '' : t.day[d.day];
      text = t.confirmEntry(t.entryParts(d, dayText));
      fields = [[plain('work'), dayText || '—'], [plain('ot'), `${d.overtime_hours || 0}`], [plain('adv'), rupees(d.advance)]];
    }
    const warning = (d.warnings || []).map((w) => t.warn[w]).filter(Boolean).join(' ');
    if (warning) text = `${t.check}${warning} ${text}`;

    set({ confirm: { fields, warning }, fallback: null, mode: 'confirm' });
    await say(text);
    // Listen for the yes or no straight after the question.
    if (state.mode === 'confirm') autoListen();
  }

  async function onNo() {
    noCount++;
    pending = null;
    set({ confirm: null, mode: 'idle' });
    if (noCount >= 2) {
      noCount = 0;
      return openFallback(T().useButtons);
    }
    await say(T().repeat);
    autoListen();
  }

  async function commit() {
    const p = pending;
    pending = null;
    noCount = 0;
    failCount = 0;
    set({ confirm: null, mode: 'idle' });
    if (!p) return;
    const t = T();

    if (p.kind === 'undo') {
      return say((await withdraw(p.entryId)) ? t.undone : t.cannotSeal);
    }

    if (p.kind === 'job') {
      const job: Job = {
        id: store.id(), maistry: p.data.maistry ?? null, site: p.data.site ?? null, rate: p.data.rate || 0,
        createdAt: deps.now(), confirmed: false, confirmAudioId: null, transcript: p.transcript,
      };
      if (p.audio) {
        job.audioSha256 = await store.putClip(job.id, p.audio);
        job.hasAudio = !!job.audioSha256;
      }
      await addSealedJob(job, {
        transcript: p.transcript,
        lang: spokenLanguage(),
        audioSha256: job.audioSha256 ?? null,
      });
      await say(t.savedJob);
      return set({ maistry: { jobId: job.id, secondsLeft: null } });
    }

    const job = activeJob();
    if (!job) return say(t.noJob);
    const id = store.id();
    const audioSha256 = p.audio ? await store.putClip(id, p.audio) : null;
    // "yesterday" moves the entry a day back, so a day worked is not logged twice.
    const dayMs = 24 * 60 * 60 * 1000;
    await addSealedEntry(
      {
        id, jobId: job.id, at: deps.now() + (p.data.day_offset || 0) * dayMs,
        day: p.kind === 'payment' ? null : p.data.day,
        overtime_hours: p.kind === 'payment' ? 0 : p.data.overtime_hours || 0,
        advance: p.data.advance || 0,
        transcript: p.transcript, status: 'confirmed', hasAudio: !!audioSha256, audioSha256, place: null,
      },
      { transcript: p.transcript, lang: spokenLanguage(), audioSha256 },
    );
    void deps.place().then((place) => { if (place) updateEntry(id, { place }); });
    await say(t.savedEntry(job.maistry || '?', totalsFor(job).due));
  }

  // ---------- Balance, statement, undo ----------
  async function answerBalance(r: Understanding) {
    let job = activeJob();
    if (!job) return say(T().noJob);
    let prefix = '';
    if (r.maistry) {
      const match = state.data.jobs.find((j) => j.maistry === r.maistry);
      if (match) {
        job = match;
        persist({ activeJobId: match.id });
      }
      if (!r.transcript.toLowerCase().includes(r.maistry.toLowerCase())) prefix = `${T().didYouMean(r.maistry)} `;
    }
    return say(prefix + T().balance(totalsFor(job)));
  }

  async function askUndo() {
    const job = activeJob();
    const last = job && state.data.entries
      .filter((e) => e.jobId === job.id && e.status !== 'replaced')
      .sort((a, b) => b.at - a.at)[0];
    if (!last) return say(T().notUnderstood);
    pending = { kind: 'undo', entryId: last.id };
    set({ confirm: { fields: [[new Date(last.at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }), describeEntry(last)]], warning: '' }, mode: 'confirm' });
    await say(T().undoConfirm(describeEntry(last)));
    if (state.mode === 'confirm') autoListen();
  }

  async function openStatement(speak: boolean) {
    const job = activeJob();
    if (!job) return say(T().noJob);
    set({ view: 'statement' });
    if (speak) await say(`${T().statement} ${T().balance(totalsFor(job))}`);
  }

  // ---------- Maistry confirmation ----------
  async function recordMaistry() {
    const box = state.maistry;
    if (!box) return;
    let left = 6;
    set({ mode: 'maistry', maistry: { ...box, secondsLeft: left } });
    const tick = setInterval(() => set({ maistry: { ...box, secondsLeft: Math.max(0, --left) } }), 1000);
    const clip = await voice.recordClip(6);
    clearInterval(tick);
    set({ mode: 'idle', maistry: null });
    if (!clip) return;
    const clipId = `${box.jobId}-maistry`;
    const audioSha256 = await store.putClip(clipId, clip);
    const at = deps.now();
    // Any six seconds of sound used to count as agreement. Read the words, and
    // confirm only when they state the rate. The maistry may not share the
    // worker's language, so the recogniser is left to detect it.
    const rate = state.data.jobs.find((j) => j.id === box.jobId)?.rate ?? 0;
    const said = await deps.transcribe(clip, 'unknown');
    const rateCheck = checkSpokenRate(said ?? '', rate);
    updateJob(box.jobId, {
      confirmAudioId: clipId, confirmed: rateCheck === 'matches', confirmedAt: at,
      confirmAudioSha256: audioSha256, maistryRateCheck: rateCheck,
    });

    // The maistry's voice joins the worker's chain rather than sitting beside
    // it, so the confirmation cannot be detached from what it confirmed.
    const sealer = await deps.sealer();
    if (sealer) {
      const chain = state.data.chain ?? [];
      const record = await seal(
        chain,
        {
          type: 'attestation',
          payload: { jobId: box.jobId, clipId, by: 'maistry', rate, rateCheck },
          transcript: said,
          lang: 'und',
          audioSha256,
          at: new Date(at).toISOString(),
        },
        sealer,
      );
      persist({
        chain: [...chain, record],
        keys: { ...state.data.keys, [sealer.keyId]: sealer.publicKey },
      });
    }
    await say({ matches: T().maistrySaved, differs: T().maistryDiffers, unheard: T().maistryUnheard }[rateCheck]);
  }

  // ---------- Binding the maistry to a number he can be asked about ----------
  //
  // His voice is already in the chain. What it does not establish is who spoke:
  // a recording proves a sentence was said, not by whom. A code sent to a
  // number he produces, and read back by him, ties the confirmation to
  // something traceable that he can later be confronted with.
  //
  // This is the one place the app relies on a key we hold, so it is kept at
  // arm's length: a separate record, a separate key, and copy that says so.

  function openOtp(jobId: string) {
    set({
      otp: { jobId, phone: '', step: 'phone', challenge: null, demoCode: null, delivery: null, busy: false, error: null },
    });
  }

  const otpPatch = (patch: Partial<OtpView>) => {
    if (state.otp) set({ otp: { ...state.otp, ...patch } });
  };

  async function sendOtp() {
    const box = state.otp;
    if (!box || box.busy) return;
    const job = state.data.jobs.find((j) => j.id === box.jobId);
    if (!job) return;

    otpPatch({ busy: true, error: null });
    try {
      const bind = await deps.attest.terms(job);
      const started = await deps.attest.start(box.phone, bind);
      otpPatch({
        step: 'code',
        challenge: started.challenge,
        demoCode: started.code ?? null,
        delivery: started.delivery,
        busy: false,
      });
    } catch (e) {
      otpPatch({ busy: false, error: e instanceof Error ? e.message : 'could not send the code' });
    }
  }

  async function submitOtp(code: string) {
    const box = state.otp;
    if (!box || box.busy || !box.challenge) return;
    const job = state.data.jobs.find((j) => j.id === box.jobId);
    if (!job) return;

    otpPatch({ busy: true, error: null });
    let attested: Attested;
    try {
      attested = await deps.attest.verify(box.challenge, code);
    } catch (e) {
      otpPatch({ busy: false, error: e instanceof Error ? e.message : 'that code did not match' });
      return;
    }

    updateJob(job.id, {
      maistryPhone: attested.attestation.phone,
      maistryAttestation: { attestation: attested.attestation, signature: attested.signature, keyId: attested.keyId },
      maistryKey: attested.publicKey,
    });

    // Sealed as its own record rather than folded into the voice confirmation:
    // the two are different kinds of evidence, signed by different keys, and a
    // reader should be able to accept one and reject the other.
    const sealer = await deps.sealer();
    if (sealer) {
      const chain = state.data.chain ?? [];
      const record = await seal(
        chain,
        {
          type: 'attestation',
          payload: {
            jobId: job.id,
            by: 'maistry-phone',
            phone: attested.attestation.phone,
            bind: attested.attestation.bind,
            verifiedAt: attested.attestation.verifiedAt,
            signature: attested.signature,
            serverKeyId: attested.keyId,
          },
          transcript: null,
          lang: 'und',
          audioSha256: null,
          at: new Date(deps.now()).toISOString(),
        },
        sealer,
      );
      persist({
        chain: [...chain, record],
        keys: { ...state.data.keys, [sealer.keyId]: sealer.publicKey },
      });
    }

    set({ otp: null });
    await say(T().maistrySaved);
  }

  // ---------- The terms signed on a second phone ----------

  async function acceptCountersign(text: string): Promise<boolean> {
    const box = state.countersign;
    const job = box && state.data.jobs.find((j) => j.id === box.jobId);
    if (!box || !job || box.done) return false;
    const fail = (error: string) => {
      set({ countersign: { ...box, error } });
      return false;
    };
    const answer = decodeAnswer(text.trim());
    if (!answer) return fail('That is not a signature from this app.');
    if (answer.role !== box.role) return fail(`That code was signed as the ${answer.role}. Start from the ${answer.role} button.`);
    if (!(await verifyCountersignature(answer, await deps.attest.terms(job)))) {
      return fail('That signature is for different terms, or it is damaged.');
    }
    const keyId = await keyIdOf(answer.publicKey);
    const own = (await deps.sealer())?.keyId;
    if (keyId === own || keyId in (state.data.keys ?? {})) {
      return fail('That was signed on this same phone. Open the first code on their phone.');
    }
    // One person's phone answering twice must not look like two people.
    const earlier = (state.data.chain ?? [])
      .map((r) => r.payload as { by?: string; jobId?: string; role?: SignRole; publicKey?: { x: string } })
      .find((p) => p.by === 'countersign' && p.jobId === job.id && p.publicKey?.x === answer.publicKey.x && p.role !== answer.role);
    const seen = (state.data.chain ?? []).some((r) => (r.payload as { signature?: string }).signature === answer.signature);
    if (seen) return fail('That answer is already saved.');
    if (earlier) return fail(`That phone has already signed as the ${earlier.role}. A witness needs their own phone.`);
    const saved = await sealNote({
      by: 'countersign', jobId: job.id, role: answer.role, verdict: answer.verdict, bind: answer.bind,
      at: answer.at, publicKey: answer.publicKey, signature: answer.signature,
    });
    if (!saved) return fail('This phone cannot sign right now, so the answer was not saved.');
    set({ countersign: { ...box, error: null, done: answer.verdict } });
    await say(answer.verdict === 'agree' ? T().signAgreed : T().signRefused);
    return true;
  }

  // ---------- Fallback buttons after two failures ----------
  async function openFallback(message: string) {
    failCount = 0;
    pending = null;
    set({
      mode: 'idle', confirm: null,
      fallback: { day: lastHeard?.day ?? null, ot: lastHeard?.overtime_hours || 0, advance: String(lastHeard?.advance || 0) },
    });
    await say(message);
  }

  async function saveFallback() {
    const f = state.fallback;
    if (!f) return;
    if (!activeJob()) return say(T().noJob);
    const advance = Number(f.advance) || 0;
    if (f.day === null && !advance) return say(T().askDay);
    pending = {
      kind: f.day === null ? 'payment' : 'entry',
      data: { day: f.day, overtime_hours: f.ot, advance },
      audio: null,
      transcript: '(buttons)',
    };
    set({ fallback: null });
    await commit();
  }

  /**
   * Re-check the whole chain, re-hashing every stored clip.
   *
   * Returns null when there is nothing sealed yet - a chain of length zero is
   * not "intact", it is absent, and the difference matters on a statement.
   */
  async function verify(): Promise<ChainVerdict | null> {
    const chain = state.data.chain ?? [];
    if (!chain.length) return null;

    // Map each record's expected digest to what the stored clip hashes to now.
    // A clip that has gone missing resolves to null and is reported.
    const digests = new Map<string, string | null>();
    for (const record of chain) {
      if (!record.audioSha256 || digests.has(record.audioSha256)) continue;
      const clipId = clipIdFor(record);
      digests.set(record.audioSha256, clipId ? await store.clipDigest(clipId) : null);
    }

    return verifyChain(chain, new Map(Object.entries(state.data.keys ?? {})), digests);
  }

  /**
   * The newest timestamp that still covers a record, if any.
   *
   * An anchor at seq N covers every record up to N. Later records are not
   * dated yet, and saying so is the point: the statement must not imply a
   * third party vouched for a row it never saw.
   */
  function anchorFor(seq: number): Anchor | null {
    const covering = (state.data.anchors ?? []).filter((a) => a.seq >= seq);
    return covering.length ? covering[0] : null;
  }

  /**
   * Alter one saved record WITHOUT re-sealing it, so the check visibly fails.
   *
   * This exists so the integrity claim can be falsified on demand rather than
   * merely asserted. It refuses unless the active job is the built-in example,
   * because a tamper switch that can reach a worker's real wages is a far
   * worse bug than having no demo at all.
   */
  function demoTamper(): boolean {
    const job = activeJob();
    if (!job || job.maistry !== DEMO_MAISTRY) return false;

    const chain = state.data.chain ?? [];
    const target = chain.findIndex((r) => r.type === 'entry');
    if (target < 0) return false;

    const record = chain[target];
    const payload = { ...(record.payload as Record<string, unknown>) };
    payload.advance = Number(payload.advance ?? 0) + 500;

    const next = [...chain];
    next[target] = { ...record, payload: payload as typeof record.payload };
    persist({ chain: next });
    return true;
  }

  /** Stamp the head now, for a judge who asks to see it happen. */
  async function anchorNow(): Promise<Anchor | null> {
    const chain = state.data.chain ?? [];
    const head = chain.at(-1);
    if (!head) return null;
    // Bypasses the hourly gap: this is an explicit request, not a background tick.
    const { anchor } = await deps.anchor(chain, [], deps.now());
    if (anchor) persist({ anchors: [...(state.data.anchors ?? []), anchor] });
    return anchor;
  }

  /** The public keys to print on a statement, so anyone can re-check it. */
  const publicKeys = () => state.data.keys ?? {};

  // ---------- A saved copy back onto a phone ----------

  /**
   * Restore a saved copy. Returns null on success, or why not.
   *
   * The old phone's key cannot be moved, by design: its records stay checkable
   * with the public key in the copy, and new ones are signed by this phone.
   */
  async function restore(text: string): Promise<string | null> {
    // Never merge into or over a record that is already here: two chains cannot
    // be joined without re-signing one of them.
    if (state.data.jobs.length) return 'This phone already has a record, so nothing was changed.';
    let bundle: Bundle;
    try {
      bundle = readBundle(text);
    } catch (e) {
      return (e as Error).message;
    }
    const check = await checkBundle(bundle);
    if (check.chain && (!check.chain.ok || check.rateMismatches.length || !check.entries.ok)) {
      return 'This copy does not match its seal, so it was not restored. Open /verify to see what differs.';
    }
    for (const [id, clip] of Object.entries(bundle.clips)) {
      await store.putClip(id, new Blob([fromBase64(clip.base64)], { type: clip.type }));
    }
    persist({ ...emptyData(), ...bundle.data, lang: bundle.data.lang ?? state.data.lang });
    set({ view: 'home' });
    return null;
  }

  // ---------- Screens and demo data ----------
  function setLang(next: Lang) {
    const current = speechMode();
    const mode = state.data.lang ? current : next === 'ta' ? 'ta' : next === 'hi' ? 'hi' : 'en';
    persist({ lang: next, speechMode: mode });
    set({ view: 'home', status: 'tap' });
  }

  function setSpeechMode(next: SpeechMode) {
    persist({ speechMode: next });
  }

  /**
   * Load the worked example, sealed and signed like real work.
   *
   * The example is what a judge or a labour officer sees first, so it has to
   * go through the same chain as a spoken entry. An example showing "not
   * sealed" would demonstrate the opposite of the point.
   */
  async function loadDemo() {
    const { job, entries } = buildDemo(deps.now(), store.id);
    const jobs = [...state.data.jobs.filter((j) => j.maistry !== DEMO_MAISTRY), job];
    const kept = state.data.entries.filter((e) => jobs.some((j) => j.id === e.jobId));

    const sealer = await deps.sealer();
    if (!sealer) {
      persist({ jobs, entries: [...kept, ...entries], activeJobId: job.id });
      return;
    }

    // A fresh chain: the example replaces itself rather than appending to
    // whatever a previous load left behind. But once the worker has sealed real
    // days, replacing the chain would strip their seals and the statement would
    // rightly say "counted but not sealed". Then the example is appended to the
    // existing chain instead, once; a second load just opens it again.
    const priorChain = state.data.chain ?? [];
    const hasReal = kept.length > 0 && priorChain.length > 0;
    if (hasReal) {
      const existing = state.data.jobs.find((j) => j.maistry === DEMO_MAISTRY);
      if (existing) {
        persist({ activeJobId: existing.id });
        return;
      }
    }
    const chain: Sealed[] = hasReal ? [...priorChain] : [];
    const sealed: Entry[] = [];

    // The terms first, exactly as a real job records them: the rate is agreed
    // before any day is priced at it, so it is seq 0. Without this the example
    // would report its own rate as unsealed, and the tamper demo would have
    // nothing to catch.
    chain.push(
      await seal(
        chain,
        {
          type: 'job',
          payload: { jobId: job.id, maistry: job.maistry, site: job.site, rate: job.rate },
          transcript: job.transcript || null,
          lang: spokenLanguage(),
          audioSha256: job.audioSha256 ?? null,
          at: new Date(job.createdAt).toISOString(),
        },
        sealer,
      ),
    );

    for (const entry of [...entries].sort((a, b) => a.at - b.at)) {
      const record = await seal(
        chain,
        {
          type: 'entry',
          payload: {
            entryId: entry.id,
            jobId: entry.jobId,
            day: entry.day,
            overtime_hours: entry.overtime_hours ?? 0,
            advance: entry.advance ?? 0,
          },
          transcript: entry.transcript || null,
          lang: 'und',
          audioSha256: entry.audioSha256 ?? null,
          at: new Date(entry.at).toISOString(),
        },
        sealer,
      );
      chain.push(record);
      sealed.push({ ...entry, seq: record.seq });
    }

    persist({
      jobs,
      entries: [...kept, ...sealed],
      activeJobId: job.id,
      chain,
      keys: hasReal ? { ...state.data.keys, [sealer.keyId]: sealer.publicKey } : { [sealer.keyId]: sealer.publicKey },
      anchors: hasReal ? state.data.anchors : [],
    });
    void anchorLater();
  }

  /** Called once in the browser. Awaitable, because loading the example now
   *  seals it, and a caller may need to know when that has finished. */
  async function init(search: string) {
    const data = store.load();
    set({ data, view: data.lang ? 'home' : 'lang' });
    // "?demo=1" (from the landing page) opens with the example. It never touches saved work.
    const query = new URLSearchParams(search);
    if (query.get('demo') === '1' && !data.jobs.length) {
      setLang(query.get('lang') === 'hi' ? 'hi' : data.lang || 'ta');
      await loadDemo();
    }
    // "?say=..." is a sentence handed over by the Flow platform's wage skill. It goes
    // through the same read-back and yes as anything typed here, so it is sealed only
    // after the worker confirms it in Kural Saatchi itself.
    const said = (query.get('say') || '').trim().slice(0, 300);
    if (said) {
      if (!state.data.lang) setLang('ta');
      await api.submitText(said);
    }
  }

  async function reset() {
    pending = null;
    const data = { ...emptyData(), lang: state.data.lang };
    store.save(data);
    set({ ...initialState, view: 'home', data });
    await store.clearClips();
  }

  const api = {
    verify, publicKeys, anchorFor, anchorNow, demoTamper,
    canTamper: () => activeJob()?.maistry === DEMO_MAISTRY && (state.data.chain?.length ?? 0) > 0,
    getState: () => state,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    init,
    setLang,
    setSpeechMode,
    loadDemo,
    reset,
    micTap,
    describeEntry,
    submitText(text: string) {
      const value = text.trim();
      if (!value) return Promise.resolve();
      typed = true;
      set({ heard: value });
      return handleText(value);
    },
    yes: commit,
    no: onNo,
    recordMaistry,
    skipMaistry: () => set({ maistry: null }),
    openOtp,
    editOtpPhone: (phone: string) => otpPatch({ phone, error: null }),
    sendOtp,
    submitOtp,
    cancelOtp: () => set({ otp: null }),
    openCountersign: (jobId: string, role: SignRole) => set({ countersign: { jobId, role, error: null, done: null } }),
    closeCountersign: () => set({ countersign: null }),
    acceptCountersign,
    editFallback(patch: Partial<Fallback>) {
      if (state.fallback) set({ fallback: { ...state.fallback, ...patch } });
    },
    saveFallback,
    setWorkerName: (workerName: string) => persist({ workerName }),
    restore,
    withdrawEntry: withdraw,
    exportBundle: () => buildBundle(state.data, (id) => store.getClip(id), deps.now()),
    selectJob: (id: string) => persist({ activeJobId: id }),
    openStatement: () => openStatement(false),
    back: () => set({ view: 'home' }),
    setTypeOpen: (typeOpen: boolean) => set({ typeOpen }),
    async answerToday() {
      set({ todayDismissed: true });
      typed = false;
      await say(T().askToday);
      await micTap();
    },
    async playClip(id: string) {
      voice.play(await store.getClip(id));
    },
  };
  return api;
}

export type Flow = ReturnType<typeof createFlow>;
