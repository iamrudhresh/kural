'use client';

// A skill opened from the Skills page: what it does, in plain words, and the file
// itself. Opening one is the only place a list loads a skill's body; the lists
// themselves stay on headers.

import { Dialog } from '@base-ui/react/dialog';
import { Tabs } from '@base-ui/react/tabs';
import { BadgeCheck, Download, FileText, Handshake, ShieldCheck, User, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { TRACK_NAMES, libraryFile, loadLibrarySkill, pick } from '@kural/skills';
import type { Skill, SkillMeta, Track } from '@kural/skills';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { TRACK_ICON } from './track-icons';

export type Publisher = { kind: 'official' | 'partner' | 'yours'; by: string };

/** Official skills are published by Kural Saatchi; partners publish their own; Studio skills are yours. */
export function publisherOf(meta: SkillMeta): Publisher {
  if (!meta.builtin) return { kind: 'yours', by: 'You' };
  if (meta.author === 'Kural Saatchi') return { kind: 'official', by: 'Kural Saatchi' };
  return { kind: 'partner', by: meta.author };
}

export function PublisherBadge({ meta, className }: { meta: SkillMeta; className?: string }) {
  const p = publisherOf(meta);
  const Icon = p.kind === 'official' ? BadgeCheck : p.kind === 'partner' ? Handshake : User;
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs text-muted-foreground', className)}>
      <Icon className={cn('size-3.5', p.kind === 'official' && 'text-[#2563eb]')} aria-hidden />
      <span>
        {p.kind === 'official' ? 'Official' : p.kind === 'partner' ? 'Partner' : 'Custom'} · by <span className="font-semibold text-foreground">{p.by}</span>
      </span>
    </span>
  );
}

export function TrackIcon({ track, className }: { track: Track; className?: string }) {
  const Icon = TRACK_ICON[track];
  return (
    <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl border-2 border-foreground bg-lavender', className)}>
      <Icon className="size-5" aria-hidden />
    </span>
  );
}

const TYPE_WORDS: Record<string, string> = {
  person: 'a name', money: 'an amount', quantity: 'a quantity', number: 'a number', choice: 'one of',
  date: 'a day', phone: 'a mobile number', text: 'words',
};

function sha256Hex(text: string): Promise<string> {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    .then((b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''));
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
}

/**
 * The button that opens a skill. `custom` carries the text of a skill written on
 * this phone; library skills are read from the bundled, digested files.
 */
export function SkillDialog({ meta, custom, children }: { meta: SkillMeta; custom?: { skill: Skill; text: string }; children: React.ReactNode }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger render={<Button variant="outline" size="sm" />}>{children}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]" />
        <Dialog.Popup className="fixed inset-x-2 top-[4dvh] bottom-[4dvh] z-50 mx-auto flex max-w-3xl flex-col overflow-hidden rounded-2xl border-2 border-foreground bg-background shadow-hard outline-none sm:inset-x-6">
          <Body meta={meta} custom={custom} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Body({ meta, custom }: { meta: SkillMeta; custom?: { skill: Skill; text: string } }) {
  const file = custom ? null : libraryFile(meta.id);
  const text = custom?.text ?? file?.text ?? '';
  const skill = useMemo(() => custom?.skill ?? loadLibrarySkill(meta.id), [custom, meta.id]);
  const heard = skill.fields.filter((f) => f.from !== 'computed');
  const worked = skill.fields.filter((f) => f.from === 'computed');
  const t = TRACK_NAMES[meta.track];

  return (
    <>
      <div className="flex items-start gap-3 border-b-2 border-foreground bg-card p-4">
        <TrackIcon track={meta.track} />
        <div className="min-w-0 flex-1">
          <Dialog.Title className="font-heading text-xl font-bold">{meta.name}</Dialog.Title>
          <PublisherBadge meta={meta} />
          <Dialog.Description className="mt-1 text-sm text-muted-foreground">{meta.description}</Dialog.Description>
        </div>
        <Dialog.Close render={<Button variant="ghost" size="icon" aria-label="Close" />}><X aria-hidden /></Dialog.Close>
      </div>

      <Tabs.Root defaultValue="about" className="flex min-h-0 flex-1 flex-col">
        <Tabs.List className="flex gap-1 border-b-2 border-foreground px-3 pt-2">
          {[['about', 'What it does'], ['file', 'Skill file']].map(([v, label]) => (
            <Tabs.Tab
              key={v}
              value={v}
              className="rounded-t-lg px-3 py-1.5 text-sm font-semibold text-muted-foreground data-[active]:bg-foreground data-[active]:text-background"
            >
              {label}
            </Tabs.Tab>
          ))}
        </Tabs.List>

        <Tabs.Panel value="about" className="min-h-0 flex-1 overflow-y-auto p-4">
          <dl className="grid gap-4 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
            <dt className="font-semibold">Pack</dt>
            <dd>{meta.pack} <span className="text-muted-foreground">· {t.en} · v{meta.version}</span></dd>

            <dt className="font-semibold">Wakes up on</dt>
            <dd className="flex flex-wrap gap-1">
              {[...new Set([...meta.triggers.strong, ...meta.triggers.phrases])].slice(0, 18).map((w) => (
                <span key={w} className="rounded-md border border-border bg-card px-1.5 py-0.5">{w}</span>
              ))}
            </dd>

            <dt className="font-semibold">Listens for</dt>
            <dd>
              <ul className="grid gap-1">
                {heard.map((f) => (
                  <li key={f.key}>
                    <span className="font-semibold">{pick(f.label, 'en')}</span>
                    <span className="text-muted-foreground"> · {TYPE_WORDS[f.type]}{f.type === 'choice' ? ` ${f.options?.map((o) => pick(o.label, 'en')).join(', ')}` : ''}</span>
                    {f.required && <span className="ml-1 rounded bg-muted px-1 text-xs font-semibold">asked if missing</span>}
                  </li>
                ))}
              </ul>
            </dd>

            {worked.length > 0 && (
              <>
                <dt className="font-semibold">Works out</dt>
                <dd>{worked.map((f) => pick(f.label, 'en')).join(', ')} <span className="text-muted-foreground">by a fixed rule, never by a model</span></dd>
              </>
            )}

            <dt className="font-semibold">Reads back in</dt>
            <dd>{meta.languages.map((l) => ({ ta: 'Tamil', hi: 'Hindi', en: 'English' })[l]).join(', ')}, the way your Instructions say</dd>

            {skill.examples.length > 0 && (
              <>
                <dt className="font-semibold">Try saying</dt>
                <dd className="grid gap-1">{skill.examples.map((e) => <q key={e.say} className="block">{e.say}</q>)}</dd>
              </>
            )}

            <dt className="font-semibold">May</dt>
            <dd>
              <ul className="grid gap-1">
                {meta.permissions.map((p) => <li key={p} className="flex gap-1.5"><ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />{p}</li>)}
                <li className="flex gap-1.5 text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />Nothing is saved, sent or filled before you hear it read back and say yes</li>
              </ul>
            </dd>
          </dl>
        </Tabs.Panel>

        <Tabs.Panel value="file" className="flex min-h-0 flex-1 flex-col gap-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold"><FileText className="size-4" aria-hidden />{custom ? `${meta.id}.skill.md` : file?.file}</span>
            <Button variant="outline" size="sm" onClick={() => download(custom ? `${meta.id}.skill.md` : (file?.file ?? `${meta.id}.skill.md`), text)}>
              <Download aria-hidden /> Download
            </Button>
          </div>
          <Digest text={text} known={file?.sha256} />
          <pre className="min-h-0 flex-1 overflow-auto rounded-xl border-2 border-foreground bg-foreground p-3 text-xs leading-relaxed text-background sm:text-sm">
            <code>{text}</code>
          </pre>
        </Tabs.Panel>
      </Tabs.Root>
    </>
  );
}

function Digest({ text, known }: { text: string; known?: string }) {
  const digest = useDigest(text, known);
  return (
    <p className="break-all text-xs text-muted-foreground">
      <span className="font-semibold text-foreground">SHA-256</span> <code>{digest ?? '…'}</code>
      <span className="block">The part between the --- lines is all Flow reads to choose a skill; the rest loads when it is chosen.</span>
    </p>
  );
}


function useDigest(text: string, known?: string): string | null {
  const [d, setD] = useState<string | null>(known ?? null);
  useEffect(() => {
    if (known) return;
    let live = true;
    sha256Hex(text).then((x) => { if (live) setD(x); });
    return () => { live = false; };
  }, [text, known]);
  return known ?? d;
}
