'use client';

// Keeps this device in step with its team, in the background. No React: it is
// started once per tab, next to the platform, and every Flow page shares it.
//
// - Pull: on start, when the tab comes back to the front, and every minute.
// - Push: an owner's change to skills, connectors or instructions, a moment after it is made.
// - Usage: one count per confirmed entry. The skill id only, never what was said.

import type { Platform } from '@/lib/flow/platform';
import { TeamError, configOf, settingsKey, teamApi } from '@/lib/flow/team';

export type SyncState = { status: 'off' | 'syncing' | 'synced' | 'offline' | 'error'; message?: string; at?: number };

let current: SyncState = { status: 'off' };
const listeners = new Set<() => void>();
function setStatus(s: SyncState) {
  current = s;
  listeners.forEach((fn) => fn());
}
export const syncState = {
  get: () => current,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

let started = false;
let pullNow: () => Promise<void> = async () => {};
export const syncNow = () => pullNow();

export function startTeamSync(platform: Platform) {
  if (started || typeof window === 'undefined') return;
  started = true;
  let applied = settingsKey(platform.getState().data); // settings as last pulled or pushed
  let lastActivity = platform.getState().data.activity[0]?.at ?? 0;
  let pushTimer: ReturnType<typeof setTimeout> | undefined;
  // Which team settings this device last applied. When it changes, the settings on
  // the phone came from the team (created, joined, pulled), not from an edit here.
  let seen = `${platform.getState().data.team?.token ?? ''}@${platform.getState().data.team?.version ?? 0}`;
  let busy = false;

  const fail = (e: unknown) => {
    if (e instanceof TeamError && e.status === 401) {
      // Removed from the team, or the team is gone: stop syncing, keep everything on the phone.
      platform.leaveTeam();
      applied = settingsKey(platform.getState().data);
      setStatus({ status: 'error', message: 'This device was removed from the team. Your books are still here.' });
      return;
    }
    const offline = e instanceof TeamError && e.status === 0;
    setStatus({ status: offline ? 'offline' : 'error', message: e instanceof Error ? e.message : String(e), at: current.at });
  };

  pullNow = async () => {
    const team = platform.getState().data.team;
    if (!team) return setStatus({ status: 'off' });
    if (busy) return;
    busy = true;
    setStatus({ status: 'syncing', at: current.at });
    try {
      const p = await teamApi(team.api).sync(team.token);
      // Staff always take the team's settings. An owner's own unsent change is kept
      // until it is pushed, unless the team moved on meanwhile.
      if (team.role !== 'owner' || p.version !== team.version || settingsKey(platform.getState().data) === applied) {
        platform.applyTeam(p, team.api, team.token);
        applied = settingsKey(platform.getState().data);
      }
      setStatus({ status: 'synced', at: Date.now() });
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  };

  const push = async () => {
    const team = platform.getState().data.team;
    if (!team || team.role !== 'owner') return;
    const key = settingsKey(platform.getState().data);
    if (key === applied) return;
    setStatus({ status: 'syncing', at: current.at });
    try {
      const p = await teamApi(team.api).push(team.token, team.version, configOf(platform.getState().data));
      platform.applyTeam(p, team.api, team.token);
      applied = settingsKey(platform.getState().data);
      setStatus({ status: 'synced', at: Date.now() });
    } catch (e) {
      if (e instanceof TeamError && e.status === 409) {
        // Changed elsewhere first: take the team's version, then the owner can redo the change.
        applied = '';
        await pullNow();
        setStatus({ status: 'error', message: e.message, at: current.at });
        return;
      }
      fail(e);
    }
  };

  platform.subscribe(() => {
    const data = platform.getState().data;
    const team = data.team;
    const newest = data.activity[0]?.at ?? 0;
    if (newest > lastActivity) {
      const fresh = data.activity.filter((a) => a.at > lastActivity);
      lastActivity = newest;
      if (team) for (const a of fresh) teamApi(team.api).usage(team.token, a.skill).catch(() => {});
    }
    if (!team) {
      applied = settingsKey(data);
      if (current.status !== 'off') setStatus({ status: 'off' });
      return;
    }
    const now = `${team.token}@${team.version}`;
    if (now !== seen) {
      seen = now;
      applied = settingsKey(data);
      return;
    }
    if (team.role === 'owner' && settingsKey(data) !== applied) {
      clearTimeout(pushTimer);
      pushTimer = setTimeout(() => void push(), 1200);
    }
  });

  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void pullNow(); });
  setInterval(() => { if (document.visibilityState === 'visible') void pullNow(); }, 60_000);
  void pullNow();
}
