// The Flow platform in the browser: the store, the engine, and the connectors,
// with one listener-based state like Kural Saatchi's controller (no framework state).

import { answer, checkSkill, connector, libraryMetas, loadLibrarySkill, loadSkill, runTurn, validSheetUrl, validVpa, TRACK_NAMES } from '@kural/skills';
import type { PageField, Profile, RunResult, Skill, SkillMeta } from '@kural/skills';
import { answerQuery, commit, demoKhata, knownNames, type Effect } from './actions.ts';
import { loadFlow, saveFlow, type Connection, type FlowData, type KeyValue } from './store.ts';
import type { SyncPayload } from '@kural/team';
import { applyTeam } from './team.ts';

export type Phase = 'idle' | 'readback' | 'asking' | 'answered' | 'saved' | 'choose' | 'none';

export interface Turn {
  heard: string;
  result: RunResult;
  phase: Phase;
  /** Shown and spoken: the read-back, a question, or what happened. */
  say: string;
  effects: Effect[];
  /** The sentence so far, when a missing field was asked for and answered. */
  carried?: string;
}

export interface PlatformState {
  data: FlowData;
  turn: Turn | null;
  history: Turn[];
}

export interface PlatformDeps {
  kv: KeyValue | null;
  speak?: (text: string, lang: string) => Promise<unknown> | unknown;
  now?: () => number;
}

export interface TurnOptions {
  channel?: string;
  url?: string;
  pageFields?: PageField[];
  pinned?: string;
}

const SPEECH: Record<string, string> = { ta: 'ta-IN', hi: 'hi-IN', en: 'en-IN' };

// Studio skills, parsed once per text. A stored file that no longer parses is skipped,
// never allowed to break the built-in skills. Module-level so React can derive the
// same list from a rendered snapshot (no hydration mismatch) without a platform.
const parsed = new Map<string, Skill | null>();
function parseCustom(text: string): Skill | null {
  if (!parsed.has(text)) {
    try { parsed.set(text, loadSkill(text, false)); } catch { parsed.set(text, null); }
  }
  return parsed.get(text) ?? null;
}
export function customSkillsOf(data: FlowData): Skill[] {
  return data.custom.flatMap((t) => { const s = parseCustom(t); return s ? [s] : []; });
}

export function createPlatform(deps: PlatformDeps) {
  const now = deps.now ?? (() => Date.now());
  let state: PlatformState = { data: loadFlow(deps.kv), turn: null, history: [] };
  const listeners = new Set<() => void>();
  let lastOptions: TurnOptions = {};

  function set(patch: Partial<PlatformState>) {
    state = { ...state, ...patch };
    listeners.forEach((fn) => fn());
  }
  function setData(data: FlowData) {
    saveFlow(deps.kv, data);
    set({ data });
  }
  // The read-back being spoken now. Hands-free listening waits for it, so the phone never
  // hears its own voice and takes it for the person's answer.
  let speaking: Promise<unknown> = Promise.resolve();
  function speak(text: string, lang: string) {
    speaking = text && deps.speak ? Promise.resolve(deps.speak(text, SPEECH[lang] ?? 'en-IN')).catch(() => undefined) : Promise.resolve();
  }

  const customSkills = () => customSkillsOf(state.data);
  function load(id: string): Skill {
    return customSkills().find((s) => s.meta.id === id) ?? loadLibrarySkill(id);
  }
  function installedMetas(): SkillMeta[] {
    const ids = new Set(state.data.installed);
    return [...libraryMetas(), ...customSkills().map((s) => s.meta)].filter((m) => ids.has(m.id));
  }

  function finish(turn: Turn) {
    set({ turn, history: [turn, ...state.history].slice(0, 20) });
    speak(turn.say, turn.result.sayLang);
    return turn;
  }

  /** One spoken (or dictated) sentence in. Handles yes / no for a pending read-back. */
  function say(text: string, options: TurnOptions = {}): Turn | null {
    const heard = text.trim();
    if (!heard) return null;
    const pending = state.turn;

    if (pending?.phase === 'readback') {
      const a = answer(heard);
      if (a === 'yes') return confirm();
      if (a === 'no') return reject();
    }

    // A missing field was asked for: the answer is added to what was said before.
    const carried = pending?.phase === 'asking' ? `${pending.carried ?? pending.heard} ${heard}` : heard;
    const opts = pending?.phase === 'asking' ? { ...lastOptions, pinned: pending.result.skill?.id } : options;
    lastOptions = opts;
    const result = runTurn({
      text: carried,
      installed: installedMetas(),
      load,
      profile: state.data.profile,
      channel: opts.channel ?? 'web',
      context: { url: opts.url, pageFields: opts.pageFields, pinned: opts.pinned },
      names: knownNames(state.data),
      now: new Date(now()),
      connected: Object.keys(state.data.connections),
    });

    if (result.status === 'query') {
      const q = answerQuery(state.data, result);
      return finish({ heard: carried, result, phase: 'answered', say: q.say, effects: q.effects });
    }
    const phase: Phase = result.status === 'ready' ? 'readback' : result.status === 'ask' ? 'asking' : result.status;
    return finish({ heard: carried, result, phase, say: result.say, effects: [], carried });
  }

  function confirm(): Turn | null {
    const t = state.turn;
    if (!t || t.phase !== 'readback') return null;
    const done = commit(state.data, t.result, t.heard, now());
    setData(done.data);
    return finish({ ...t, phase: 'saved', say: done.message, effects: done.effects });
  }

  function reject(): Turn | null {
    const t = state.turn;
    if (!t) return null;
    const lang = state.data.profile.readbackLang;
    const sayAgain = lang === 'ta' ? 'சரி, சேமிக்கவில்லை. மீண்டும் சொல்லுங்கள்.' : lang === 'hi' ? 'ठीक है, सेव नहीं किया। फिर से बोलिए।' : 'Okay, not saved. Say it again.';
    return finish({ ...t, phase: 'idle', say: sayAgain, effects: [] });
  }

  return {
    getState: () => state,
    /** Resolves when the last read-back, question or reply has finished speaking. */
    spoken: () => speaking,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    installedMetas,
    say,
    confirm,
    reject,
    clearTurn: () => set({ turn: null }),
    install(id: string) {
      if (state.data.installed.includes(id)) return;
      setData({ ...state.data, installed: [...state.data.installed, id] });
    },
    uninstall(id: string) {
      setData({ ...state.data, installed: state.data.installed.filter((x) => x !== id) });
    },
    /**
     * Connects an app. UPI needs a valid UPI ID and Sheets a deployed Apps Script URL;
     * a bad value is refused here so a connector can never be half set up.
     */
    connect(id: string, config: Omit<Connection, 'at'> = {}): { ok: boolean; error?: string } {
      const c = connector(id);
      if (!c || c.kind !== 'app') return { ok: false, error: 'Not an app connector.' };
      const conn: Connection = { at: now() };
      if (c.setup === 'upi') {
        if (!validVpa(config.vpa ?? '')) return { ok: false, error: 'That does not look like a UPI ID (name@bank).' };
        conn.vpa = (config.vpa ?? '').trim();
      }
      if (c.setup === 'sheet') {
        if (!validSheetUrl(config.url ?? '')) return { ok: false, error: 'Paste the web app URL that ends in /exec.' };
        conn.url = (config.url ?? '').trim();
      }
      setData({ ...state.data, connections: { ...state.data.connections, [id]: conn } });
      return { ok: true };
    },
    /** Applies settings pulled from the team (or the team just created or joined). The books are untouched. */
    applyTeam(payload: SyncPayload, api: string, token: string) {
      setData(applyTeam(state.data, payload, api, token, now()));
    },
    /** Leaves the team on this device only; the settings it had stay as they are. */
    leaveTeam() {
      const { team: _gone, ...rest } = state.data;
      setData({ ...rest, webhooks: [] });
    },
    disconnect(id: string) {
      const { [id]: _gone, ...rest } = state.data.connections;
      setData({ ...state.data, connections: rest });
    },
    customSkills,
    /** Installs a Studio skill only if it parses and passes its own examples. */
    addCustom(text: string): { ok: boolean; error?: string } {
      const check = checkSkill(text, libraryMetas(), new Date(now()));
      if (!check.ok) return { ok: false, error: check.error };
      if (!check.allPass) return { ok: false, error: 'Its own examples do not pass yet.' };
      const id = check.skill.meta.id;
      // A newer version replaces the old one with the same id; unreadable files are dropped.
      const custom = [...state.data.custom.filter((t) => { const s = parseCustom(t); return s && s.meta.id !== id; }), text];
      setData({ ...state.data, custom, installed: [...new Set([...state.data.installed, id])] });
      return { ok: true };
    },
    removeCustom(id: string) {
      const custom = state.data.custom.filter((t) => parseCustom(t)?.meta.id !== id);
      setData({ ...state.data, custom, installed: state.data.installed.filter((x) => x !== id) });
    },
    setProfile(patch: Partial<Profile>) {
      setData({ ...state.data, profile: { ...state.data.profile, ...patch } });
    },
    loadDemo() {
      const existing = new Set(state.data.khata.map((e) => e.id));
      const demo = demoKhata(now()).filter((e) => !existing.has(e.id));
      setData({
        ...state.data,
        profile: { ...state.data.profile, business: state.data.profile.business || 'Anbu Stores, Madurai' },
        khata: [...demo, ...state.data.khata],
      });
    },
    reset() {
      setData(loadFlow(null));
      set({ turn: null, history: [] });
    },
    reload() {
      set({ data: loadFlow(deps.kv) });
    },
  };
}

export type Platform = ReturnType<typeof createPlatform>;

export { TRACK_NAMES };
