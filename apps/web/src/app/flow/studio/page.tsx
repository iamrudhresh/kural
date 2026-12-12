'use client';

import { ArrowLeft, CheckCircle2, CircleAlert, Download, RotateCcw, Upload, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { STUDIO_TEMPLATE, checkSkill, libraryMetas } from '@kural/skills';
import { Button } from '@/components/ui/button';
import { customSkillsOf } from '@/lib/flow/platform';
import { usePlatform } from '@/features/flow/use-platform';
import { cn } from '@/lib/utils';

export default function Studio() {
  const [state, platform] = usePlatform();
  const [text, setText] = useState(STUDIO_TEMPLATE);
  const [note, setNote] = useState('');
  const deferred = useDeferredValue(text);
  // Checked as you type, against the real library, exactly as `npm test` checks built-in skills.
  const check = useMemo(() => checkSkill(deferred, libraryMetas()), [deferred]);
  const mine = customSkillsOf(state.data);
  const lines = text.split('\n').length;

  function install() {
    const r = platform?.addCustom(text);
    setNote(r?.ok ? 'Installed on this phone. Go to Speak and say one of its examples.' : r?.error ?? '');
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <section>
        <Link href="/flow/store" className="inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> Skills
        </Link>
        <h1 className="mt-2 font-serif text-4xl">Create a skill</h1>
        <p className="mt-1 max-w-3xl text-muted-foreground">
          A skill is a Markdown file anyone can write: a header saying when to use it, the boxes to fill, how to read them back,
          and examples that prove it works. It is checked as you type, against every other skill, and installs only when its own
          examples pass. No code, no app update.
        </p>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section className="grid content-start gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="skill-file" className="font-heading font-bold">tailor-order.skill.md <span className="font-normal text-muted-foreground">· {lines} lines</span></label>
            <Button variant="ghost" size="sm" onClick={() => setText(STUDIO_TEMPLATE)}><RotateCcw aria-hidden /> Start again</Button>
          </div>
          <textarea
            id="skill-file"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            rows={28}
            className="w-full rounded-2xl border-2 border-foreground bg-foreground p-4 font-mono text-[13px] leading-relaxed text-background outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <p className="text-xs text-muted-foreground">
            Try it: change <code>amount: 450</code> in the examples to 500 and watch the check fail. Or add a garment.
          </p>
        </section>

        <section className="grid content-start gap-3" aria-live="polite">
          {!check.ok ? (
            <div className="rounded-2xl border-2 border-destructive bg-card p-4">
              <div className="flex items-center gap-2 font-heading font-bold text-destructive"><XCircle className="size-5" aria-hidden /> Not a valid skill yet</div>
              <p className="mt-1 text-sm">{check.error}</p>
              {check.line && <p className="mt-1 text-xs text-muted-foreground">Look at line {check.line} of the part it names.</p>}
            </div>
          ) : (
            <>
              <div className={cn('rounded-2xl border-2 border-foreground p-4 shadow-hard-sm', check.allPass ? 'bg-[#e3f4ea]' : 'bg-[#fff1d6]')}>
                <div className="flex items-center gap-2 font-heading text-lg font-bold">
                  {check.allPass ? <CheckCircle2 className="size-5" aria-hidden /> : <CircleAlert className="size-5" aria-hidden />}
                  {check.skill.meta.name}: {check.examples.filter((e) => e.pass).length} of {check.examples.length} examples pass
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {check.skill.fields.length} boxes · {Object.keys(check.skill.readback).join(', ')} read-backs · track {check.skill.meta.track} · {check.skill.meta.proof === 'seal' ? 'sealed' : 'confirm before saving'}
                </p>
                {check.warnings.map((w) => <p key={w} className="mt-1 text-sm">⚠ {w}</p>)}
                <Button className="mt-3 h-10" disabled={!check.allPass || !platform} onClick={install}>
                  <Upload aria-hidden /> Install on this phone
                </Button>
                {note && <p className="mt-2 text-sm font-semibold">{note} {note.startsWith('Installed') && <Link href="/flow" className="underline">Speak</Link>}</p>}
              </div>
              <ol className="grid gap-2">
                {check.examples.map((e) => (
                  <li key={e.say} className={cn('rounded-xl border-2 p-3 text-sm', e.pass ? 'border-foreground bg-card' : 'border-destructive bg-card')}>
                    <div className="font-semibold">{e.pass ? '✓' : '✗'} “{e.say}”</div>
                    <div className="mt-1 text-muted-foreground" lang={e.lang}>{e.readback || '(no read-back)'}</div>
                    {e.routedTo !== check.skill.meta.id && (
                      <div className="mt-1 text-destructive">Routed to {e.routedTo ?? 'no skill'}. Add a trigger phrase this sentence uses.</div>
                    )}
                    {e.wrong.map((w) => (
                      <div key={w.key} className="mt-1 text-destructive">{w.key}: expected {String(w.expected)}, heard {w.got === undefined ? 'nothing' : String(w.got)}</div>
                    ))}
                  </li>
                ))}
              </ol>
            </>
          )}

          {mine.length > 0 && (
            <div className="rounded-2xl border-2 border-foreground bg-card p-4">
              <h2 className="font-heading font-bold">Your skills on this phone</h2>
              <ul className="mt-2 grid gap-2 text-sm">
                {mine.map((s) => (
                  <li key={s.meta.id} className="flex items-center justify-between gap-2">
                    <span>{s.meta.name} <span className="text-muted-foreground">v{s.meta.version}</span></span>
                    <span className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => {
                        const t = state.data.custom.find((x) => x.includes(`\nid: ${s.meta.id}\n`));
                        if (t) {
                          const url = URL.createObjectURL(new Blob([t], { type: 'text/markdown' }));
                          Object.assign(document.createElement('a'), { href: url, download: `${s.meta.id}.skill.md` }).click();
                          URL.revokeObjectURL(url);
                        }
                      }}><Download aria-hidden /> File</Button>
                      <Button variant="destructive" size="sm" onClick={() => platform?.removeCustom(s.meta.id)}>Remove</Button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
