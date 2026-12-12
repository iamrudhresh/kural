// What the Flow platform keeps on this device: installed skills, the user's
// instructions, and what the connectors wrote (khata, bills, records).
// No server copy, as with Kural Saatchi's wage record.

import { CONNECTORS, DEFAULT_INSTALLED, DEFAULT_PROFILE } from '@kural/skills';
import type { Bill, KhataEntry, Profile, Value } from '@kural/skills';
import type { Role, Webhook } from '@kural/team';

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
  /** App connectors the user connected, with what they gave to connect them. */
  connections: Record<string, Connection>;
  /** Set when this device is in a team: its settings come from the team and sync through the cloud. */
  team?: TeamLink;
  /** Custom connectors the team admin added: confirmed entries from the chosen skills are posted there. */
  webhooks: Webhook[];
}

/**
 * This device's place in a team. The token was given to this device once, when
 * it created or joined the team; the server keeps only its hash.
 */
export interface TeamLink {
  api: string;
  token: string;
  teamId: string;
  teamName: string;
  memberId: string;
  memberName: string;
  role: Role;
  /** The team settings version this device last applied. */
  version: number;
  syncedAt: number;
}

export interface Connection {
  at: number;
  /** UPI: the shop's UPI ID. */
  vpa?: string;
  /** Google Sheets: the web-app URL of the script in the user's own sheet. */
  url?: string;
}

/** Apps that need no account and send nothing by themselves start connected. */
export const defaultConnections = (): Record<string, Connection> =>
  Object.fromEntries(CONNECTORS.filter((c) => c.kind === 'app' && c.defaultOn).map((c) => [c.id, { at: 0 }]));

export const emptyFlowData = (): FlowData => ({
  installed: [...DEFAULT_INSTALLED],
  profile: { ...DEFAULT_PROFILE },
  khata: [],
  bills: [],
  records: [],
  activity: [],
  custom: [],
  connections: defaultConnections(),
  webhooks: [],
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
      connections: d.connections && typeof d.connections === 'object' && !Array.isArray(d.connections) ? d.connections : base.connections,
      webhooks: Array.isArray(d.webhooks) ? d.webhooks : [],
      ...(d.team && typeof d.team === 'object' && typeof d.team.token === 'string' ? { team: d.team } : {}),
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
