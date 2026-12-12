'use client';

import { BarChart3, KeyRound, LayoutDashboard, LayoutGrid, LogOut, Plug, SlidersHorizontal, Users, Webhook } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { SyncPayload, TeamConfig } from '@kural/team';
import { ApiError, DEFAULT_API, api, type CatalogueConnector, type CatalogueSkill, type Session } from './api';
import { ConnectorsSection, InstructionsSection, MembersSection, OverviewSection, SkillsSection, UsageSection, WebhooksSection } from './sections';

const KEY = 'flow.admin.v1';

const SECTIONS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'skills', label: 'Skills', icon: LayoutGrid },
  { id: 'connectors', label: 'Connectors', icon: Plug },
  { id: 'custom', label: 'Custom connectors', icon: Webhook },
  { id: 'instructions', label: 'Instructions', icon: SlidersHorizontal },
  { id: 'usage', label: 'Usage', icon: BarChart3 },
] as const;
export type SectionId = (typeof SECTIONS)[number]['id'];

export interface Ctx {
  session: Session;
  sync: SyncPayload;
  catalogue: { skills: CatalogueSkill[]; connectors: CatalogueConnector[] };
  /** Saves part of the team settings; resolves to an error message, or null when saved. */
  save: (patch: Partial<TeamConfig>) => Promise<string | null>;
  go: (s: SectionId) => void;
}

export default function AdminPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // The Flow app opens this page with the key in the fragment, which browsers
    // never send to a server. Keep it here, then take it out of the address bar.
    const h = new URLSearchParams(location.hash.slice(1));
    const key = h.get('key');
    if (key) {
      const s = { key, api: h.get('api') || DEFAULT_API };
      localStorage.setItem(KEY, JSON.stringify(s));
      history.replaceState(null, '', location.pathname);
      setSession(s);
    } else {
      try {
        const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null;
        if (saved?.key) setSession(saved);
      } catch {
        /* a damaged entry just means signing in again */
      }
    }
    setReady(true);
  }, []);

  const signOut = () => {
    localStorage.removeItem(KEY);
    setSession(null);
  };

  if (!ready) return null;
  if (!session) return <SignIn onSession={(s) => { localStorage.setItem(KEY, JSON.stringify(s)); setSession(s); }} />;
  return <Admin session={session} signOut={signOut} />;
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl border-2 border-foreground bg-lavender font-heading text-lg font-bold" aria-hidden>F</span>
      <span className="leading-tight">
        <span className="block font-heading text-lg font-bold">Flow for Business</span>
        <span className="block text-xs text-muted">Admin</span>
      </span>
    </div>
  );
}

function SignIn({ onSession }: { onSession: (s: Session) => void }) {
  const [key, setKey] = useState('');
  const [url, setUrl] = useState(DEFAULT_API);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-6 px-4">
      <Brand />
      <form
        className="grid gap-3 rounded-2xl border-2 border-foreground bg-card p-5 shadow-hard"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          const s = { key: key.trim(), api: url.trim().replace(/\/$/, '') };
          try {
            const r = await api(s).sync();
            if (r.member.role !== 'owner') throw new ApiError(403, 'That key belongs to a staff phone. Use the owner\'s admin key.');
            onSession(s);
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <h1 className="flex items-center gap-2 font-serif text-3xl"><KeyRound className="size-6" aria-hidden /> Sign in</h1>
        <p className="text-sm text-muted">
          On the owner&apos;s phone, open Flow → Team → <em>Open admin panel</em>, or copy the admin key from there and paste it here.
        </p>
        <label className="grid gap-1 text-sm font-semibold">Admin key
          <input value={key} onChange={(e) => setKey(e.target.value)} className="h-10 rounded-xl border-2 border-foreground bg-white px-3 font-mono text-sm" placeholder="flw_…" required />
        </label>
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">Team service address</summary>
          <input value={url} onChange={(e) => setUrl(e.target.value)} className="mt-1 h-10 w-full rounded-xl border-2 border-foreground bg-white px-3 text-sm" />
        </details>
        <button disabled={busy || !key.trim()} className="h-10 rounded-xl border-2 border-foreground bg-foreground font-semibold text-background disabled:opacity-50">
          {busy ? 'Checking…' : 'Sign in'}
        </button>
        {error && <p className="text-sm font-semibold text-danger" role="alert">{error}</p>}
      </form>
      <p className="text-xs text-muted">The admin panel sees settings and usage counts. It cannot see any shop&apos;s khata, bills or customers: they stay on the phones.</p>
    </main>
  );
}

function Admin({ session, signOut }: { session: Session; signOut: () => void }) {
  const [sync, setSync] = useState<SyncPayload | null>(null);
  const [catalogue, setCatalogue] = useState<Ctx['catalogue'] | null>(null);
  const [error, setError] = useState('');
  const [section, setSection] = useState<SectionId>('overview');

  const load = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([api(session).sync(), api(session).catalogue()]);
      if (s.member.role !== 'owner') {
        setError('This key belongs to a staff phone. Sign in with the owner\'s admin key.');
        return;
      }
      setSync(s);
      setCatalogue(c);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [session]);

  useEffect(() => { void load(); }, [load]);

  const save: Ctx['save'] = async (patch) => {
    if (!sync) return 'Not loaded yet.';
    try {
      setSync(await api(session).save(sync.version, patch));
      return null;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) await load();
      return e instanceof Error ? e.message : String(e);
    }
  };

  if (error && !sync) {
    return (
      <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 px-4">
        <Brand />
        <p className="rounded-2xl border-2 border-foreground bg-card p-4 font-semibold text-danger" role="alert">{error}</p>
        <div className="flex gap-2">
          <button onClick={() => void load()} className="h-10 rounded-xl border-2 border-foreground px-4 font-semibold">Try again</button>
          <button onClick={signOut} className="h-10 rounded-xl border-2 border-foreground px-4 font-semibold">Sign out</button>
        </div>
      </main>
    );
  }
  if (!sync || !catalogue) return <main className="grid min-h-dvh place-items-center text-muted">Loading…</main>;

  const ctx: Ctx = { session, sync, catalogue, save, go: setSection };
  return (
    <div className="mx-auto grid min-h-dvh max-w-6xl gap-4 px-3 py-3 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-6">
      <aside className="md:sticky md:top-3 md:self-start">
        <div className="rounded-2xl border-2 border-foreground bg-card p-3 shadow-hard-sm">
          <Brand />
          <p className="mt-3 truncate font-heading font-bold">{sync.team.name}</p>
          <p className="text-xs text-muted">Signed in as {sync.member.name} · owner</p>
          <nav className="mt-3 flex gap-1 overflow-x-auto md:grid md:overflow-visible" aria-label="Admin">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                onClick={() => setSection(s.id)}
                aria-current={section === s.id ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold ${section === s.id ? 'bg-foreground text-background' : 'hover:bg-lavender'}`}
              >
                <s.icon className="size-4" aria-hidden /> {s.label}
              </button>
            ))}
          </nav>
          <button onClick={signOut} className="mt-3 flex items-center gap-2 px-3 text-sm text-muted hover:text-foreground"><LogOut className="size-4" aria-hidden /> Sign out</button>
        </div>
      </aside>
      <main className="min-w-0 pb-10">
        {section === 'overview' && <OverviewSection ctx={ctx} />}
        {section === 'members' && <MembersSection ctx={ctx} />}
        {section === 'skills' && <SkillsSection ctx={ctx} />}
        {section === 'connectors' && <ConnectorsSection ctx={ctx} />}
        {section === 'custom' && <WebhooksSection ctx={ctx} />}
        {section === 'instructions' && <InstructionsSection ctx={ctx} />}
        {section === 'usage' && <UsageSection ctx={ctx} />}
      </main>
    </div>
  );
}
