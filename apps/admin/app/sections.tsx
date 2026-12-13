'use client';

import { Check, Copy, Plus, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BRAND } from '@kural/brand';
import type { Invite, Member, UsageRow, Webhook } from '@kural/team';
import { api } from './api';
import type { Ctx } from './page';

// ---------- small pieces ----------

function Head({ title, note, children }: { title: string; note: string; children?: React.ReactNode }) {
  return (
    <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-serif text-4xl">{title}</h1>
        <p className="mt-1 max-w-2xl text-muted">{note}</p>
      </div>
      {children}
    </header>
  );
}

const card = 'rounded-2xl border-2 border-foreground bg-card p-4';
const btn = 'inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-foreground px-3 text-sm font-semibold disabled:opacity-50';
const btnDark = `${btn} bg-foreground text-background`;
const input = 'h-10 w-full rounded-xl border-2 border-foreground bg-white px-3 text-sm';

function Status({ error, saved }: { error: string; saved: boolean }) {
  if (error) return <p className="text-sm font-semibold text-danger" role="alert">{error}</p>;
  return saved ? <p className="flex items-center gap-1 text-sm font-semibold text-forest" role="status"><Check className="size-4" aria-hidden /> Saved. Phones pick it up within a minute.</p> : null;
}

/** One save at a time, with its result shown next to the control. */
function useSave(ctx: Ctx) {
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (patch: Parameters<Ctx['save']>[0]) => {
    setBusy(true);
    setSaved(false);
    const e = await ctx.save(patch);
    setBusy(false);
    setError(e ?? '');
    setSaved(!e);
    return !e;
  };
  return { run, error, saved, busy };
}

function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full border-2 border-foreground transition-colors disabled:opacity-50 ${on ? 'bg-forest' : 'bg-white'}`}
    >
      <span className={`absolute top-0.5 size-5 rounded-full border-2 border-foreground bg-white transition-all ${on ? 'left-5' : 'left-0.5'}`} />
    </button>
  );
}

export function Logo({ id }: { id: string }) {
  const b = BRAND[id];
  const box = 'grid size-11 shrink-0 place-items-center rounded-xl border-2 border-foreground bg-white';
  if (b) return <span className={box} aria-hidden><svg viewBox="0 0 24 24" className="size-6" fill={b.hex}><path d={b.path} /></svg></span>;
  if (id === 'upi' || id === 'tally') {
    return <span className={`${box} font-heading text-xs font-extrabold italic`} style={{ color: id === 'upi' ? '#097939' : '#1d4f91' }} aria-hidden>{id === 'upi' ? 'UPI' : 'Tally'}</span>;
  }
  return <span className={`${box} bg-lavender font-heading font-bold`} aria-hidden>{id.slice(0, 2).toUpperCase()}</span>;
}

const skillOf = (text: string) => ({
  id: /^id:\s*(.+)$/m.exec(text)?.[1]?.trim() ?? '?',
  name: /^name:\s*(.+)$/m.exec(text)?.[1]?.trim() ?? 'Custom skill',
  description: /^description:\s*(.+)$/m.exec(text)?.[1]?.trim() ?? '',
});

// ---------- Overview ----------

export function OverviewSection({ ctx }: { ctx: Ctx }) {
  const { sync, catalogue, session } = ctx;
  const [members, setMembers] = useState<Member[]>([]);
  const [usage, setUsage] = useState<UsageRow[]>([]);
  useEffect(() => {
    api(session).members().then((r) => setMembers(r.members), () => {});
    api(session).usage(14).then((r) => setUsage(r.rows), () => {});
  }, [session]);
  const skillsOn = catalogue.skills.filter((s) => sync.config.skills[s.id] !== false).length + sync.config.customSkills.length;
  const appsOn = Object.values(sync.config.connectors).filter((c) => c.on).length;
  const total = usage.reduce((s, r) => s + r.count, 0);
  const tiles = [
    { label: 'Members', value: members.length, go: 'members' as const },
    { label: 'Skills on', value: skillsOn, go: 'skills' as const },
    { label: 'Apps connected', value: appsOn, go: 'connectors' as const },
    { label: 'Entries, last 14 days', value: total, go: 'usage' as const },
  ];
  return (
    <>
      <Head title={sync.team.name} note={`Settings version ${sync.version}, changed ${new Date(sync.updatedAt).toLocaleString('en-IN')}.`} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <button key={t.label} onClick={() => ctx.go(t.go)} className={`${card} text-left hover:shadow-hard-sm`}>
            <span className="block font-heading text-4xl font-bold">{t.value}</span>
            <span className="text-sm text-muted">{t.label}</span>
          </button>
        ))}
      </div>
      <UsageBars rows={usage} days={14} />
      <div className={`${card} mt-4 grid gap-1 text-sm sm:grid-cols-2`}>
        <p><strong>Kept in the cloud:</strong> members, which skills and apps are on, UPI ID and sheet link, read-back instructions, and a count of entries per skill per day.</p>
        <p><strong>Never in the cloud:</strong> khata entries, bills, invoices, amounts, customers and what anyone said. Those stay on each phone.</p>
      </div>
    </>
  );
}

function UsageBars({ rows, days }: { rows: UsageRow[]; days: number }) {
  const series = useMemo(() => {
    const out: { day: string; count: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      out.push({ day: d, count: rows.filter((r) => r.day === d).reduce((s, r) => s + r.count, 0) });
    }
    return out;
  }, [rows, days]);
  const max = Math.max(1, ...series.map((s) => s.count));
  return (
    <figure className={`${card} mt-4`}>
      <figcaption className="mb-3 font-heading font-bold">Entries per day</figcaption>
      <div className="flex h-32 items-end gap-1.5" role="img" aria-label={`Entries per day for the last ${days} days`}>
        {series.map((s) => (
          <div key={s.day} className="flex h-full flex-1 flex-col justify-end" title={`${s.day}: ${s.count}`}>
            <div className="rounded-t-md border-2 border-foreground bg-lavender" style={{ height: `${Math.max(4, (s.count / max) * 100)}%`, opacity: s.count ? 1 : 0.35 }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted"><span>{series[0]?.day.slice(5)}</span><span>today</span></div>
    </figure>
  );
}

// ---------- Members ----------

export function MembersSection({ ctx }: { ctx: Ctx }) {
  const a = api(ctx.session);
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const reload = () => {
    a.members().then((r) => setMembers(r.members), (e: Error) => setError(e.message));
    a.invites().then((r) => setInvites(r.invites), (e: Error) => setError(e.message));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(reload, [ctx.session]);
  const act = (p: Promise<unknown>) => p.then(reload, (e: Error) => setError(e.message));

  return (
    <>
      <Head title="Members" note="Everyone who uses Kural for this shop. Staff use the skills; only owners change settings.">
        <div className="flex gap-2">
          <button className={btnDark} onClick={() => act(a.invite('staff'))}><UserPlus className="size-4" aria-hidden /> Invite staff</button>
          <button className={btn} onClick={() => act(a.invite('owner'))}>Invite an owner</button>
        </div>
      </Head>
      {invites.length > 0 && (
        <section className={`${card} mb-4`}>
          <h2 className="font-heading font-bold">Open invite codes</h2>
          <p className="text-sm text-muted">Each works once, for 7 days. On the phone: Kural → Team → Join.</p>
          <ul className="mt-2 grid gap-2">
            {invites.map((i) => (
              <li key={i.code} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-dashed border-foreground px-3 py-2">
                <span><span className="font-mono text-xl font-bold tracking-widest">{i.code}</span> <span className="text-sm text-muted">· {i.role} · until {new Date(i.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></span>
                <span className="flex gap-2">
                  <button className={btn} onClick={() => void navigator.clipboard.writeText(i.code).then(() => { setCopied(i.code); setTimeout(() => setCopied(''), 1500); })}>
                    {copied === i.code ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />} Copy
                  </button>
                  <button className={btn} onClick={() => act(a.revoke(i.code))}>Cancel</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className={card}>
        <table className="w-full text-sm">
          <thead className="text-left text-muted">
            <tr><th className="py-1 font-semibold">Name</th><th className="font-semibold">Role</th><th className="hidden font-semibold sm:table-cell">Joined</th><th className="font-semibold">Last seen</th><th /></tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id} className="border-t border-foreground/20">
                <td className="py-2 font-semibold">{m.name}{m.id === ctx.sync.member.id && <span className="font-normal text-muted"> (you)</span>}</td>
                <td>{m.role}</td>
                <td className="hidden sm:table-cell">{new Date(m.joinedAt).toLocaleDateString('en-IN')}</td>
                <td>{m.lastSeenAt ? new Date(m.lastSeenAt).toLocaleString('en-IN') : 'never'}</td>
                <td className="text-right">
                  {m.id !== ctx.sync.member.id && (
                    <button className={btn} aria-label={`Remove ${m.name}`} onClick={() => { if (confirm(`Remove ${m.name}? Their phone stops syncing; their books stay on their phone.`)) act(a.remove(m.id)); }}>
                      <UserMinus className="size-4" aria-hidden /> Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {error && <p className="mt-3 text-sm font-semibold text-danger" role="alert">{error}</p>}
    </>
  );
}

// ---------- Skills ----------

export function SkillsSection({ ctx }: { ctx: Ctx }) {
  const { sync, catalogue } = ctx;
  const s = useSave(ctx);
  const [text, setText] = useState('');
  const custom = sync.config.customSkills.map((t) => ({ text: t, ...skillOf(t) }));
  const on = (id: string) => sync.config.skills[id] !== false;
  const setOn = (id: string, v: boolean) => void s.run({ skills: { ...sync.config.skills, [id]: v } });

  return (
    <>
      <Head title="Skills" note="Turn skills on or off for every phone in the team, and publish your own skills to the team." />
      <section className="grid gap-3 sm:grid-cols-2">
        {catalogue.skills.map((k) => (
          <article key={k.id} className={`${card} flex items-start gap-3`}>
            <div className="min-w-0 flex-1">
              <h3 className="font-heading font-bold">{k.name}</h3>
              <p className="text-xs text-muted">by {k.author} · {k.track.replace('-', ' ')}</p>
              <p className="mt-1 text-sm text-muted">{k.description}</p>
            </div>
            <Toggle on={on(k.id)} onChange={(v) => setOn(k.id, v)} label={`${k.name} on for the team`} disabled={s.busy} />
          </article>
        ))}
      </section>

      <h2 className="mt-6 font-heading text-xl font-bold">Your team&apos;s skills</h2>
      <section className="mt-2 grid gap-3 sm:grid-cols-2">
        {custom.map((k) => (
          <article key={k.id} className={`${card} flex items-start gap-3 border-dashed`}>
            <div className="min-w-0 flex-1">
              <h3 className="font-heading font-bold">{k.name}</h3>
              <p className="text-xs text-muted">published by your team · {k.id}</p>
              <p className="mt-1 text-sm text-muted">{k.description}</p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <Toggle on={on(k.id)} onChange={(v) => setOn(k.id, v)} label={`${k.name} on for the team`} disabled={s.busy} />
              <button className={btn} aria-label={`Remove ${k.name}`} onClick={() => void s.run({ customSkills: sync.config.customSkills.filter((t) => t !== k.text) })}><Trash2 className="size-4" aria-hidden /></button>
            </div>
          </article>
        ))}
      </section>
      <form
        className={`${card} mt-3 grid gap-2`}
        onSubmit={async (e) => {
          e.preventDefault();
          const id = skillOf(text).id;
          const others = sync.config.customSkills.filter((t) => skillOf(t).id !== id);
          if (await s.run({ customSkills: [...others, text], skills: { ...sync.config.skills, [id]: true } })) setText('');
        }}
      >
        <h3 className="font-heading font-bold">Publish a skill to the team</h3>
        <p className="text-sm text-muted">Write it in Kural → Skills → Create a skill, download the file, and paste it here. It is checked against its own examples before any phone gets it. Same id replaces the old version.</p>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} className="rounded-xl border-2 border-foreground bg-white p-3 font-mono text-xs" placeholder={'---\nid: tailor-order\nname: Tailor order\n…'} />
        <div><button className={btnDark} disabled={s.busy || !text.trim()}><Plus className="size-4" aria-hidden /> Check and publish</button></div>
      </form>
      <div className="mt-3"><Status error={s.error} saved={s.saved} /></div>
    </>
  );
}

// ---------- Connectors ----------

export function ConnectorsSection({ ctx }: { ctx: Ctx }) {
  const { sync, catalogue } = ctx;
  const s = useSave(ctx);
  const apps = catalogue.connectors.filter((c) => c.kind === 'app');
  const [draft, setDraft] = useState<Record<string, { vpa?: string; url?: string }>>({});
  const current = (id: string) => sync.config.connectors[id];
  const isOn = (id: string, defaultOn: boolean) => current(id)?.on ?? defaultOn;
  const save = (id: string, on: boolean) => {
    const value = { ...current(id), ...draft[id], on };
    return s.run({ connectors: { ...sync.config.connectors, [id]: value } });
  };

  return (
    <>
      <Head title="Connectors" note="Connect the apps the whole shop uses. The UPI ID and the sheet are set once here and reach every phone." />
      <div className="grid gap-3 sm:grid-cols-2">
        {apps.map((c) => (
          <article key={c.id} className={`${card} grid content-start gap-3`}>
            <div className="flex items-start gap-3">
              <Logo id={c.id} />
              <div className="min-w-0 flex-1">
                <h3 className="font-heading text-lg font-bold leading-tight">{c.name}</h3>
                <p className="text-xs text-muted">by {c.by}</p>
              </div>
              <Toggle
                on={isOn(c.id, c.defaultOn)}
                onChange={(v) => void save(c.id, v)}
                label={`${c.name} for the team`}
                disabled={s.busy || (!isOn(c.id, c.defaultOn) && c.setup === 'upi' && !(draft[c.id]?.vpa ?? current(c.id)?.vpa)) || (!isOn(c.id, c.defaultOn) && c.setup === 'sheet' && !(draft[c.id]?.url ?? current(c.id)?.url))}
              />
            </div>
            <p className="text-sm text-muted">{c.description}</p>
            {c.setup === 'upi' && (
              <label className="grid gap-1 text-sm font-semibold">Shop UPI ID
                <span className="flex gap-2">
                  <input className={input} placeholder="anbustores@okaxis" value={draft[c.id]?.vpa ?? current(c.id)?.vpa ?? ''} onChange={(e) => setDraft({ ...draft, [c.id]: { vpa: e.target.value.trim() } })} />
                  <button className={btn} disabled={s.busy} onClick={() => void save(c.id, true)}>Save</button>
                </span>
              </label>
            )}
            {c.setup === 'sheet' && (
              <label className="grid gap-1 text-sm font-semibold">Sheet web app URL
                <span className="flex gap-2">
                  <input className={input} placeholder="https://script.google.com/macros/s/…/exec" value={draft[c.id]?.url ?? current(c.id)?.url ?? ''} onChange={(e) => setDraft({ ...draft, [c.id]: { url: e.target.value.trim() } })} />
                  <button className={btn} disabled={s.busy} onClick={() => void save(c.id, true)}>Save</button>
                </span>
                <span className="text-xs font-normal text-muted">Set up the script in your sheet from Kural → Connectors → Google Sheets.</span>
              </label>
            )}
          </article>
        ))}
      </div>
      <div className="mt-3"><Status error={s.error} saved={s.saved} /></div>
    </>
  );
}

// ---------- Custom connectors (webhooks) ----------

export function WebhooksSection({ ctx }: { ctx: Ctx }) {
  const { sync, catalogue } = ctx;
  const s = useSave(ctx);
  const skills = [...catalogue.skills.map((k) => ({ id: k.id, name: k.name })), ...sync.config.customSkills.map(skillOf)];
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const hooks = sync.config.webhooks;

  return (
    <>
      <Head title="Custom connectors" note="Send confirmed entries to your own system: an order board, an accounting tool, Zapier or Make. Each entry is posted once, after the yes, as JSON." />
      <div className="grid gap-3">
        {hooks.map((h) => (
          <article key={h.id} className={`${card} flex flex-wrap items-start justify-between gap-3`}>
            <div className="min-w-0">
              <h3 className="font-heading font-bold">{h.name}</h3>
              <p className="break-all text-xs text-muted">{h.url}</p>
              <p className="mt-1 text-sm">Gets entries from: {h.skills.map((id) => skills.find((k) => k.id === id)?.name ?? id).join(', ')}</p>
            </div>
            <button className={btn} onClick={() => void s.run({ webhooks: hooks.filter((x) => x.id !== h.id) })}><Trash2 className="size-4" aria-hidden /> Remove</button>
          </article>
        ))}
        {!hooks.length && <p className="text-sm text-muted">None yet.</p>}
      </div>
      <form
        className={`${card} mt-4 grid gap-3`}
        onSubmit={async (e) => {
          e.preventDefault();
          const id = `hook-${Date.now().toString(36)}`;
          const next: Webhook[] = [...hooks, { id, name, url, skills: picked }];
          if (await s.run({ webhooks: next })) { setName(''); setUrl(''); setPicked([]); }
        }}
      >
        <h3 className="font-heading font-bold">Add a custom connector</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold">Name<input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Order board" /></label>
          <label className="grid gap-1 text-sm font-semibold">URL (https)<input className={input} value={url} onChange={(e) => setUrl(e.target.value.trim())} placeholder="https://hooks.zapier.com/hooks/catch/…" /></label>
        </div>
        <fieldset>
          <legend className="text-sm font-semibold">Skills that send to it</legend>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {skills.map((k) => (
              <label key={k.id} className={`cursor-pointer rounded-xl border-2 border-foreground px-3 py-1 text-sm font-semibold ${picked.includes(k.id) ? 'bg-foreground text-background' : 'bg-white'}`}>
                <input type="checkbox" className="sr-only" checked={picked.includes(k.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, k.id] : picked.filter((x) => x !== k.id))} />
                {k.name}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-xs text-muted">The phone posts <code>{'{ date, skill, customer, amount, details, heard }'}</code>. Phones show &quot;Sent to {name || 'it'}&quot; on the saved card, so staff know where entries go.</p>
        <div><button className={btnDark} disabled={s.busy || !name.trim() || !url || !picked.length}><Plus className="size-4" aria-hidden /> Add connector</button></div>
      </form>
      <div className="mt-3"><Status error={s.error} saved={s.saved} /></div>
    </>
  );
}

// ---------- Instructions ----------

export function InstructionsSection({ ctx }: { ctx: Ctx }) {
  const p = ctx.sync.config.profile;
  const s = useSave(ctx);
  const [f, setF] = useState({ ...p, names: p.names.join(', ') });
  const choice = <K extends 'readbackLang' | 'honorific' | 'length'>(k: K, options: { v: string; label: string }[]) => (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o.v} type="button" aria-pressed={f[k] === o.v} onClick={() => setF({ ...f, [k]: o.v })} className={`rounded-xl border-2 border-foreground px-3 py-1.5 text-sm font-semibold ${f[k] === o.v ? 'bg-foreground text-background' : 'bg-white'}`}>{o.label}</button>
      ))}
    </div>
  );
  return (
    <>
      <Head title="Instructions" note="How Kural reads back to everyone in the shop, and the shop details printed on bills." />
      <form
        className={`${card} grid max-w-2xl gap-4`}
        onSubmit={(e) => {
          e.preventDefault();
          void s.run({ profile: { ...f, names: f.names.split(/[,\n]/).map((x) => x.trim()).filter(Boolean) } });
        }}
      >
        <label className="grid gap-1 text-sm font-semibold">Shop name (on bills and reminders)<input className={input} value={f.business} onChange={(e) => setF({ ...f, business: e.target.value })} /></label>
        <label className="grid gap-1 text-sm font-semibold">GSTIN (optional)<input className={`${input} font-mono`} value={f.gstin ?? ''} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })} maxLength={15} /></label>
        <div className="grid gap-1 text-sm font-semibold">Read back in{choice('readbackLang', [{ v: 'ta', label: 'தமிழ்' }, { v: 'hi', label: 'हिंदी' }, { v: 'en', label: 'English' }])}</div>
        <div className="grid gap-1 text-sm font-semibold">Speak to staff{choice('honorific', [{ v: 'respect', label: 'With respect (neenga / aap)' }, { v: 'friendly', label: 'Friendly (nee / tum)' }])}</div>
        <div className="grid gap-1 text-sm font-semibold">Read-back length{choice('length', [{ v: 'full', label: 'Everything' }, { v: 'short', label: 'Just name and money' }])}</div>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={f.codeMix} onChange={(e) => setF({ ...f, codeMix: e.target.checked })} className="size-4" /> Mix English words in (Tanglish / Hinglish)</label>
        <label className="grid gap-1 text-sm font-semibold">Dictionary: names the shop says often
          <textarea rows={3} className="rounded-xl border-2 border-foreground bg-white p-3 text-sm font-normal" value={f.names} onChange={(e) => setF({ ...f, names: e.target.value })} placeholder="Murugan, Selvi, Lakshmi" />
          <span className="text-xs font-normal text-muted">Spelled the way you want them on bills and in the khata.</span>
        </label>
        <div><button className={btnDark} disabled={s.busy}>Save instructions</button></div>
        <Status error={s.error} saved={s.saved} />
      </form>
    </>
  );
}

// ---------- Usage ----------

export function UsageSection({ ctx }: { ctx: Ctx }) {
  const [days, setDays] = useState(14);
  const [rows, setRows] = useState<UsageRow[]>([]);
  const [error, setError] = useState('');
  useEffect(() => { api(ctx.session).usage(days).then((r) => setRows(r.rows), (e: Error) => setError(e.message)); }, [ctx.session, days]);
  const name = (id: string) => ctx.catalogue.skills.find((k) => k.id === id)?.name ?? ctx.sync.config.customSkills.map(skillOf).find((k) => k.id === id)?.name ?? id;
  const sum = (key: (r: UsageRow) => string) => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + r.count);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const bySkill = sum((r) => name(r.skill));
  const byPerson = sum((r) => r.memberName);
  const max = Math.max(1, ...bySkill.map(([, n]) => n));
  return (
    <>
      <Head title="Usage" note="How many entries each skill saved, and by whom. Counts only: what was said and the amounts stay on the phones.">
        <div className="flex gap-1">
          {[7, 14, 30].map((d) => (
            <button key={d} onClick={() => setDays(d)} className={`${btn} ${days === d ? 'bg-foreground text-background' : ''}`}>{d} days</button>
          ))}
        </div>
      </Head>
      <UsageBars rows={rows} days={days} />
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section className={card}>
          <h2 className="mb-2 font-heading font-bold">By skill</h2>
          {bySkill.length ? bySkill.map(([k, n]) => (
            <div key={k} className="mb-1.5 grid grid-cols-[8rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-sm">
              <span className="truncate">{k}</span>
              <span className="h-3 rounded-full border-2 border-foreground bg-lavender" style={{ width: `${(n / max) * 100}%` }} />
              <span className="text-right font-semibold">{n}</span>
            </div>
          )) : <p className="text-sm text-muted">No entries in this period.</p>}
        </section>
        <section className={card}>
          <h2 className="mb-2 font-heading font-bold">By person</h2>
          {byPerson.length ? (
            <ul className="grid gap-1 text-sm">{byPerson.map(([k, n]) => <li key={k} className="flex justify-between"><span>{k}</span><strong>{n}</strong></li>)}</ul>
          ) : <p className="text-sm text-muted">No entries in this period.</p>}
        </section>
      </div>
      {error && <p className="mt-3 text-sm font-semibold text-danger" role="alert">{error}</p>}
    </>
  );
}
