'use client';

import { Check, Cloud, CloudOff, Copy, ExternalLink, LogOut, RefreshCw, ShieldCheck, UserMinus, UserPlus, Users } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Member } from '@kural/team';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { syncNow, syncState } from '@/features/flow/team-sync';
import { usePlatform } from '@/features/flow/use-platform';
import { ADMIN_URL, TEAM_API, configOf, teamApi } from '@/lib/flow/team';

const ago = (ms?: number) => {
  if (!ms) return 'not yet';
  const s = Math.round((Date.now() - ms) / 1000);
  return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(ms).toLocaleString('en-IN');
};

export default function TeamPage() {
  const [state] = usePlatform();
  const team = state.data.team;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <section>
        <h1 className="flex items-center gap-2 font-serif text-4xl"><Users className="size-8" aria-hidden /> Team</h1>
        <p className="mt-1 max-w-2xl text-muted-foreground">
          Optional, for an employer or a union: run Kural on several phones with the same skills, connectors and instructions. Settings sync; entries never leave a phone.
        </p>
      </section>
      <Pledge />
      {team ? <InTeam /> : <NoTeam />}
    </div>
  );
}

/** The line that keeps the record the shop's own: said on the page, not only in a policy. */
function Pledge() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-2xl border-2 border-foreground bg-card p-4">
        <h2 className="flex items-center gap-2 font-heading font-bold"><Cloud className="size-4" aria-hidden /> Shared with your team</h2>
        <p className="mt-1 text-sm text-muted-foreground">Which skills are on, connected apps (UPI ID, sheet), read-back instructions, and how many entries each skill made.</p>
      </div>
      <div className="rounded-2xl border-2 border-foreground bg-card p-4">
        <h2 className="flex items-center gap-2 font-heading font-bold"><CloudOff className="size-4" aria-hidden /> Stays on this phone</h2>
        <p className="mt-1 text-sm text-muted-foreground">Your khata, bills, invoices, customers and what you said. The team service has no place to keep them. An entry goes elsewhere only through a connector you chose, after your yes.</p>
      </div>
    </div>
  );
}

function NoTeam() {
  const [state, platform] = usePlatform();
  const [shop, setShop] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [joinName, setJoinName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Fill from Instructions once they have loaded from this phone.
    setShop((s) => s || state.data.profile.business);
    setName((n) => n || state.data.profile.name);
    setJoinName((n) => n || state.data.profile.name);
  }, [state.data.profile.business, state.data.profile.name]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <form
        className="grid content-start gap-3 rounded-2xl border-2 border-foreground bg-card p-4 shadow-hard-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            // The team starts with this phone's settings, so nothing the owner set up is lost.
            const r = await teamApi().create(shop, name, configOf(state.data));
            platform?.applyTeam(r, TEAM_API, r.token);
          });
        }}
      >
        <h2 className="font-heading text-xl font-bold">Start a team</h2>
        <p className="text-sm text-muted-foreground">You become the owner. This phone&apos;s skills, connectors and instructions become the team&apos;s.</p>
        <label className="grid gap-1 text-sm font-semibold">Shop name<Input value={shop} onChange={(e) => setShop(e.target.value)} placeholder="Anbu Stores, Madurai" className="h-10 text-base font-normal" required /></label>
        <label className="grid gap-1 text-sm font-semibold">Your name<Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Anbu" className="h-10 text-base font-normal" required /></label>
        <Button type="submit" disabled={busy || !shop.trim() || !name.trim()}><Users aria-hidden /> Start the team</Button>
      </form>

      <form
        className="grid content-start gap-3 rounded-2xl border-2 border-foreground bg-card p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const r = await teamApi().join(code, joinName);
            platform?.applyTeam(r, TEAM_API, r.token);
          });
        }}
      >
        <h2 className="font-heading text-xl font-bold">Join a team</h2>
        <p className="text-sm text-muted-foreground">Type the code the shop owner gave you. Each code works once, for a week.</p>
        <label className="grid gap-1 text-sm font-semibold">Invite code
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABCD-EFGH" className="h-10 font-mono text-base tracking-widest" autoCapitalize="characters" required />
        </label>
        <label className="grid gap-1 text-sm font-semibold">Your name<Input value={joinName} onChange={(e) => setJoinName(e.target.value)} placeholder="Kavi" className="h-10 text-base font-normal" required /></label>
        <Button type="submit" variant="outline" disabled={busy || code.replace(/[^A-Z0-9]/gi, '').length !== 8 || !joinName.trim()}><UserPlus aria-hidden /> Join</Button>
      </form>
      {error && <p className="font-semibold text-destructive sm:col-span-2" role="alert">{error}</p>}
    </div>
  );
}

function InTeam() {
  const [state, platform] = usePlatform();
  const team = state.data.team!;
  const sync = useSyncExternalStore(syncState.subscribe, syncState.get, syncState.get);
  const owner = team.role === 'owner';
  const [invite, setInvite] = useState<{ code: string; expiresAt: string } | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  const loadMembers = () => {
    if (owner) teamApi(team.api).members(team.token).then((r) => setMembers(r.members), (e: Error) => setError(e.message));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(loadMembers, [owner, team.token]);

  const copy = (text: string, what: string) => {
    void navigator.clipboard.writeText(text).then(() => { setCopied(what); setTimeout(() => setCopied(''), 1500); });
  };
  const inviteText = invite
    ? `Join ${team.teamName} on Kural. Open Kural, tap Team, choose Join, and type this code: ${invite.code} (works once, for 7 days).`
    : '';
  // The admin key travels in the URL fragment, which the browser never sends to any server.
  const adminLink = `${ADMIN_URL}/#key=${encodeURIComponent(team.token)}&api=${encodeURIComponent(team.api)}`;

  return (
    <div className="grid gap-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-foreground bg-card p-4 shadow-hard-sm">
        <div>
          <h2 className="font-heading text-2xl font-bold">{team.teamName}</h2>
          <p className="text-sm text-muted-foreground">
            You are <strong>{team.memberName}</strong> · {owner ? 'owner' : 'staff'} · settings version {team.version}
          </p>
          <p className="mt-1 text-sm" role="status">
            {sync.status === 'syncing' ? 'Syncing…' : sync.status === 'offline' ? 'Offline: using the settings on this phone.' : sync.status === 'error' ? sync.message : `Synced ${ago(sync.at ?? team.syncedAt)}`}
          </p>
          {!owner && <p className="mt-1 text-xs text-muted-foreground">The owner sets skills, connectors and instructions. Changes made on this phone are replaced at the next sync.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void syncNow()}><RefreshCw aria-hidden /> Sync now</Button>
          {owner && (
            <a href={adminLink} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-foreground bg-foreground px-3 text-sm font-semibold text-background">
              <ShieldCheck className="size-4" aria-hidden /> Open admin panel <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
      </section>

      {owner && (
        <section className="grid gap-3 rounded-2xl border-2 border-foreground bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-xl font-bold">Invite your team</h2>
            <Button onClick={() => teamApi(team.api).invite(team.token, 'staff').then(setInvite, (e: Error) => setError(e.message))}>
              <UserPlus aria-hidden /> New invite code
            </Button>
          </div>
          {invite && (
            <div className="grid gap-2 rounded-xl border-2 border-dashed border-foreground p-3">
              <p className="font-mono text-3xl font-bold tracking-widest">{invite.code}</p>
              <p className="text-xs text-muted-foreground">Works once, until {new Date(invite.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}.</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => copy(invite.code, 'code')}>{copied === 'code' ? <Check aria-hidden /> : <Copy aria-hidden />} Copy code</Button>
                <a className="inline-flex h-8 items-center rounded-xl border-2 border-foreground px-3 text-sm font-semibold hover:bg-lavender" href={`https://wa.me/?text=${encodeURIComponent(inviteText)}`} target="_blank" rel="noreferrer">
                  Send on WhatsApp
                </a>
              </div>
            </div>
          )}
          <ul className="grid gap-1.5">
            {members.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 rounded-xl border-2 border-foreground/30 px-3 py-2 text-sm">
                <span><strong>{m.name}</strong> <span className="text-muted-foreground">· {m.role}{m.id === team.memberId ? ' · you' : ''} · last seen {m.lastSeenAt ? ago(Date.parse(m.lastSeenAt)) : 'never'}</span></span>
                {m.id !== team.memberId && (
                  <Button size="sm" variant="ghost" aria-label={`Remove ${m.name}`} onClick={() => teamApi(team.api).remove(team.token, m.id).then(loadMembers, (e: Error) => setError(e.message))}>
                    <UserMinus aria-hidden /> Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold">Use the admin panel on another computer</summary>
            <p className="mt-1 text-muted-foreground">Copy the admin key and paste it on the admin panel&apos;s sign-in page. Anyone with this key can change the team&apos;s settings, so keep it like a password.</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => copy(team.token, 'key')}>{copied === 'key' ? <Check aria-hidden /> : <Copy aria-hidden />} Copy admin key</Button>
          </details>
        </section>
      )}

      {state.data.webhooks.length > 0 && (
        <section className="rounded-2xl border-2 border-foreground bg-card p-4 text-sm">
          <h2 className="font-heading text-lg font-bold">Custom connectors from your team</h2>
          <p className="text-muted-foreground">After your yes, these receive the confirmed entry from the skills listed:</p>
          <ul className="mt-1 list-disc pl-5">
            {state.data.webhooks.map((w) => <li key={w.id}><strong>{w.name}</strong> · {w.skills.join(', ')} · <span className="break-all">{new URL(w.url).host}</span></li>)}
          </ul>
        </section>
      )}

      {error && <p className="font-semibold text-destructive" role="alert">{error}</p>}
      <div>
        <Button variant="ghost" onClick={() => { if (confirm('Leave the team on this device? Your books stay on this phone.')) platform?.leaveTeam(); }}>
          <LogOut aria-hidden /> Leave the team on this device
        </Button>
      </div>
    </div>
  );
}
