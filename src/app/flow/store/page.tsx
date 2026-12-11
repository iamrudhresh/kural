'use client';

import { Check, FileText, Plus, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { CHANNELS, CONNECTORS, TRACKS, TRACK_NAMES, libraryMetas } from '@kural/skills';
import { Button } from '@/components/ui/button';
import { customSkillsOf } from '@/lib/flow/platform';
import { usePlatform } from '@/features/flow/use-platform';
import { cn } from '@/lib/utils';

const STATUS = { built: 'Working', coming: 'Next' } as const;

export default function SkillStore() {
  const [state, platform] = usePlatform();
  const metas = libraryMetas();
  const installed = new Set(state.data.installed);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <section>
        <h1 className="font-serif text-4xl">Skill Store</h1>
        <p className="mt-1 max-w-2xl text-muted-foreground">
          A skill is one Markdown file: what to listen for, which boxes to fill, and how to read it back in Tamil, Hindi and English.
          Small business is the deep pack. The other tracks show the same engine running other people&apos;s forms.
        </p>
      </section>

      {TRACKS.map((track) => {
        const inTrack = metas.filter((m) => m.track === track);
        if (!inTrack.length) return null;
        const t = TRACK_NAMES[track];
        return (
          <section key={track} aria-labelledby={`track-${track}`} className="grid gap-3">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h2 id={`track-${track}`} className="font-heading text-xl font-bold">{t.pack}</h2>
              <span className="text-sm text-muted-foreground">{t.en} · {t.ta} · {t.hi}</span>
              {track === 'small-business' && <span className="rounded-full bg-foreground px-2 py-0.5 text-xs font-semibold text-background">our track</span>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {inTrack.map((m) => {
                const on = installed.has(m.id);
                return (
                  <article key={m.id} className={cn('flex flex-col rounded-2xl border-2 border-foreground bg-card p-4', on && 'shadow-hard-sm')}>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-heading text-lg font-bold">{m.name}</h3>
                      {m.proof === 'seal' && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-foreground bg-lavender px-2 py-0.5 text-xs font-semibold">
                          <ShieldCheck className="size-3.5" aria-hidden /> sealed
                        </span>
                      )}
                    </div>
                    <p className="mt-1 flex-1 text-sm text-muted-foreground">{m.description}</p>
                    <div className="mt-3 flex flex-wrap gap-1 text-xs">
                      {m.languages.map((l) => <span key={l} className="rounded-md bg-muted px-1.5 py-0.5 font-semibold uppercase">{l}</span>)}
                      {m.connectors.map((c) => <span key={c} className="rounded-md border border-border px-1.5 py-0.5">{c}</span>)}
                    </div>
                    {m.permissions.length > 0 && (
                      <details className="mt-2 text-xs">
                        <summary className="cursor-pointer font-semibold">What it may do</summary>
                        <ul className="mt-1 list-disc pl-4 text-muted-foreground">{m.permissions.map((p) => <li key={p}>{p}</li>)}</ul>
                      </details>
                    )}
                    <div className="mt-3 flex items-center gap-2">
                      {on ? (
                        <Button variant="outline" onClick={() => platform?.uninstall(m.id)} aria-label={`Remove ${m.name}`}>
                          <Check aria-hidden /> Installed
                        </Button>
                      ) : (
                        <Button onClick={() => platform?.install(m.id)} aria-label={`Install ${m.name}`}>
                          <Plus aria-hidden /> Install
                        </Button>
                      )}
                      <Link href={`/flow/skills/${m.id}`} className="inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline">
                        <FileText className="size-4" aria-hidden /> Read the file
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-foreground bg-lavender p-4">
        <div>
          <h2 className="font-heading text-xl font-bold">Write your own</h2>
          <p className="text-sm">A tailor, a mandi agent or a CA can add a task as one file. It installs only when its own examples pass.</p>
          {customSkillsOf(state.data).length > 0 && (
            <p className="mt-1 text-sm font-semibold">On this phone: {customSkillsOf(state.data).map((c) => c.meta.name).join(', ')}</p>
          )}
        </div>
        <Link href="/flow/studio" className="rounded-xl border-2 border-foreground bg-foreground px-4 py-2 font-semibold text-background">Open Skill Studio</Link>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="font-heading text-xl font-bold">Connectors</h2>
          <p className="text-sm text-muted-foreground">Where a confirmed entry goes. A skill names the connectors it needs.</p>
          <ul className="mt-3 grid gap-2">
            {CONNECTORS.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-3 rounded-xl border-2 border-foreground bg-card p-3">
                <span>
                  <span className="font-semibold">{c.name}</span>
                  <span className="block text-sm text-muted-foreground">{c.description}</span>
                </span>
                <Status s={c.status} />
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="font-heading text-xl font-bold">Channels</h2>
          <p className="text-sm text-muted-foreground">Where the words come in. Wispr Flow is the voice in each.</p>
          <ul className="mt-3 grid gap-2">
            {CHANNELS.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-3 rounded-xl border-2 border-foreground bg-card p-3">
                <span>
                  <span className="font-semibold">{c.name}</span>
                  <span className="block text-sm text-muted-foreground">{c.description}</span>
                </span>
                <Status s={c.status} />
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

function Status({ s }: { s: 'built' | 'coming' }) {
  return (
    <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold', s === 'built' ? 'bg-foreground text-background' : 'border-2 border-dashed border-border text-muted-foreground')}>
      {STATUS[s]}
    </span>
  );
}
