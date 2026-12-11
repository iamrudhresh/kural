// What the Flow platform keeps on this device: installed skills, the user's
// instructions, and what the connectors wrote (khata, bills, records).
// No server copy, as with Kural Saatchi's wage record.

import { DEFAULT_INSTALLED, DEFAULT_PROFILE } from '@kural/skills';
import type { Bill, KhataEntry, Profile, Value } from '@kural/skills';

/** A confirmed record from a skill that has no book of its own (complaint, intake card, quiz answer). */
export interface FlowRecord {
  id: string;
  at: number;
  skill: string;
  values: Record<string, Value>;
  heard: string;
  readback: string;
}

export interface Activity {
  at: number;
  skill: string;
  summary: string;
}

export interface FlowData {
  installed: string[];
  profile: Profile;
  khata: KhataEntry[];
  bills: Bill[];
  records: FlowRecord[];
  activity: Activity[];
  /** Skill files written in the Skill Studio, as text. Checked again every time they load. */
  custom: string[];
}

export const emptyFlowData = (): FlowData => ({
  installed: [...DEFAULT_INSTALLED],
  profile: { ...DEFAULT_PROFILE },
  khata: [],
  bills: [],
  records: [],
  activity: [],
  custom: [],
});

/** The storage the store needs: localStorage in the browser, a Map in tests. */
export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY = 'flow.v1';

export function loadFlow(kv: KeyValue | null): FlowData {
  const base = emptyFlowData();
  if (!kv) return base;
  try {
    const raw = kv.getItem(KEY);
    if (!raw) return base;
    const d = JSON.parse(raw) as Partial<FlowData>;
    return {
      installed: Array.isArray(d.installed) ? d.installed.map(String) : base.installed,
      profile: { ...base.profile, ...(d.profile ?? {}) },
      khata: Array.isArray(d.khata) ? d.khata : [],
      bills: Array.isArray(d.bills) ? d.bills : [],
      records: Array.isArray(d.records) ? d.records : [],
      activity: Array.isArray(d.activity) ? d.activity.slice(0, 50) : [],
      custom: Array.isArray(d.custom) ? d.custom.filter((t) => typeof t === 'string').slice(0, 20) : [],
    };
  } catch {
    // A damaged entry must not lock the shopkeeper out; start clean and keep going.
    return base;
  }
}

export function saveFlow(kv: KeyValue | null, data: FlowData) {
  kv?.setItem(KEY, JSON.stringify(data));
}

export function clearFlow(kv: KeyValue | null) {
  kv?.removeItem(KEY);
}

export function browserKV(): KeyValue | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function memoryKV(): KeyValue {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
}
