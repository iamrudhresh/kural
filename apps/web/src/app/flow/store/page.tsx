'use client';

import { Switch } from '@base-ui/react/switch';
import { BookOpen, Plus, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { TRACKS, TRACK_NAMES, libraryMetas } from '@kural/skills';
import type { SkillMeta, Track } from '@kural/skills';
import { customSkillsOf } from '@/lib/flow/platform';
import { usePlatform } from '@/features/flow/use-platform';
import { PublisherBadge, SkillDialog, TrackIcon, publisherOf } from '@/features/flow/skill-dialog';
import { cn } from '@/lib/utils';

/** Tracks whose skills are working prototypes, not a full pack. */
const PREVIEW: Track[] = ['civic', 'healthcare', 'education'];

export default function SkillsPage() {
  const [state, platform] = usePlatform();
  const [track, setTrack] = useState<Track | 'all'>('all');
  const installed = new Set(state.data.installed);
  // The small-business pack leads, in the order a shop uses it; the other tracks follow.
  const ORDER = ['khata', 'sale-bill', 'gst-invoice', 'any-form'];
  const rank = (m: SkillMeta) => TRACKS.indexOf(m.track) * 100 + (ORDER.includes(m.id) ? ORDER.indexOf(m.id) : 50);
  const library = [...libraryMetas()].sort((a, b) => rank(a) - rank(b));
  const mine = customSkillsOf(state.data);
  // One problem, one product: the shop's pack is the product. Other tracks are a "coming next"
  // shelf to show the engine travels, never switched on from here.
  const shown = (m: SkillMeta) => m.track === 'small-business' && (track === 'all' || m.track === track);
  const later = library.filter((m) => m.track !== 'small-business');

  // The wage witness is the product. The shop skills are optional add-ons for the employer.
  const official = library.filter((m) => m.id === 'wage-witness');
  const partner = library.filter((m) => m.id !== 'wage-witness' && shown(m));
  const yours = mine.filter((s) => shown(s.meta));

  const card = (meta: SkillMeta, custom?: { skill: (typeof mine)[number]; text: string }) => {
    const on = installed.has(meta.id);
    return (
      <article key={meta.id} className={cn('flex flex-col gap-3 rounded-2xl border-2 border-foreground bg-card p-4', on && 'shadow-hard-sm')}>
        <div className="flex items-start gap-3">
          <TrackIcon track={meta.track} />
          <div className="min-w-0 flex-1">
            <h3 className="font-heading text-lg leading-tight font-bold">{meta.name}</h3>
            <PublisherBadge meta={meta} />
          </div>
          <Switch.Root
            checked={on}
            onCheckedChange={(v) => (v ? platform?.install(meta.id) : platform?.uninstall(meta.id))}
            aria-label={`${on ? 'Turn off' : 'Turn on'} ${meta.name}`}
            className="relative mt-1 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-foreground bg-muted transition-colors data-[checked]:bg-foreground"
          >
            <Switch.Thumb className="block size-4 translate-x-0.5 rounded-full border-2 border-foreground bg-card transition-transform data-[checked]:translate-x-[1.3rem]" />
          </Switch.Root>
        </div>
        <p className="flex-1 text-sm text-muted-foreground">{meta.description}</p>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {PREVIEW.includes(meta.track) && meta.builtin && <span className="rounded-md border-2 border-dashed border-border px-1.5 py-0.5 font-semibold">Preview</span>}
          {meta.proof === 'seal' && (
            <span className="inline-flex items-center gap-1 rounded-md bg-lavender px-1.5 py-0.5 font-semibold"><ShieldCheck className="size-3.5" aria-hidden /> sealed</span>
          )}
          {meta.languages.map((l) => <span key={l} className="rounded-md bg-muted px-1.5 py-0.5 font-semibold uppercase">{l}</span>)}
          <span className="ml-auto">
            <SkillDialog meta={meta} custom={custom ? { skill: custom.skill, text: custom.text } : undefined}>
              <BookOpen aria-hidden /> View skill
            </SkillDialog>
          </span>
        </div>
      </article>
    );
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl">Skills</h1>
          <p className="mt-1 max-w-2xl text-muted-foreground">
            A skill teaches Kural Saatchi one job: what to listen for, which boxes to fill, and how to read it back.
            Turn on the ones we publish, add a partner&apos;s, or write your own.
          </p>
        </div>
        <Link href="/flow/studio" className="inline-flex items-center gap-1.5 rounded-xl border-2 border-foreground bg-foreground px-4 py-2 font-semibold text-background shadow-hard-sm">
          <Plus className="size-4" aria-hidden /> Create skill
        </Link>
      </section>


      {official.length > 0 && (
        <Section title="The main skill" note="The wage witness: one spoken sentence a day, read back, sealed on the worker's phone. On for every new phone.">
          {official.map((m) => card(m))}
        </Section>
      )}
      {partner.length > 0 && (
        <Section title="Optional add-ons" note="Off unless you switch them on. For the employer who also keeps a shop: credit khata, sale bills, GST invoices. Saved entries show under Books.">
          {partner.map((m) => card(m))}
        </Section>
      )}
      <Section title="Coming later · same engine, other places" note="The engine reads any skill file, so other forms are a file away. Not part of this product yet: shown, not switched on.">
        {later.map((m) => (
          <article key={m.id} className="flex flex-col gap-2 rounded-2xl border-2 border-dashed border-foreground/40 bg-card/60 p-4">
            <div className="flex items-start gap-3">
              <TrackIcon track={m.track} />
              <div className="min-w-0 flex-1">
                <h3 className="font-heading text-lg leading-tight font-bold">{m.name}</h3>
                <p className="text-xs text-muted-foreground">{TRACK_NAMES[m.track].en}</p>
              </div>
              <span className="shrink-0 rounded-md border-2 border-dashed border-border px-1.5 py-0.5 text-xs font-semibold">Coming</span>
            </div>
            <p className="text-sm text-muted-foreground">{m.description}</p>
          </article>
        ))}
      </Section>
      <Section title="Your skills" note="Written in the Skill Studio on this phone. Each one installs only when its own examples pass.">
        {yours.map((s) => card(s.meta, { skill: s, text: state.data.custom.find((x) => x.includes(`\nid: ${s.meta.id}\n`)) ?? '' }))}
        <Link
          href="/flow/studio"
          className="grid min-h-40 place-items-center rounded-2xl border-2 border-dashed border-foreground/50 p-4 text-center text-sm font-semibold hover:bg-lavender"
        >
          <span><Plus className="mx-auto mb-1 size-6" aria-hidden />Create a skill<span className="block font-normal text-muted-foreground">A tailor, a mandi agent or a CA can add their own job</span></span>
        </Link>
      </Section>
    </div>
  );
}

function Section({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <div>
        <h2 className="font-heading text-xl font-bold">{title}</h2>
        <p className="text-sm text-muted-foreground">{note}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}
