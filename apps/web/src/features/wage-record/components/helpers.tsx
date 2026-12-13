'use client';

import { ChevronDown, Minus, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { I18N } from '@kural/core';
import type { Lang } from '@kural/core';
import type { Flow, FlowState } from '../controller';
import { L } from './label';

/** The maistry confirms the rate in their own voice. */
export function MaistryCard({ state, lang, flow }: { state: FlowState; lang: Lang; flow: Flow }) {
  if (!state.maistry) return null;
  const job = state.data.jobs.find((j) => j.id === state.maistry!.jobId);
  const left = state.maistry.secondsLeft;
  return (
    <Card id="maistryBox">
      <CardContent className="space-y-3">
        <L k="maistryConfirm" lang={lang} className="text-lg font-bold" />
        <p className="text-muted-foreground">“{job?.maistry}: {lang === 'hi' ? 'हाँ,' : lang === 'en' ? 'Yes,' : 'ஆமா,'} {job?.rate}”</p>
        <div className="grid grid-cols-2 gap-3">
          <Button id="maistryRec" disabled={left !== null} onClick={flow.recordMaistry} className="h-auto py-3 text-lg font-bold">
            {left === null ? <L k="recordMaistry" lang={lang} /> : <span>● {left}s</span>}
          </Button>
          <Button id="maistrySkip" variant="outline" disabled={left !== null} onClick={flow.skipMaistry} className="h-auto py-3 text-lg">
            <L k="skip" lang={lang} />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

const DAYS = [['1', 'fullDay'], ['0.5', 'halfDay'], ['0', 'noWork']] as const;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '00'];

/** Big buttons and a number pad, shown after two failed tries. */
export function FallbackPad({ state, lang, flow }: { state: FlowState; lang: Lang; flow: Flow }) {
  const f = state.fallback;
  if (!f) return null;
  const press = (key: string) =>
    flow.editFallback({ advance: key === 'C' ? '0' : String(Number((f.advance === '0' ? '' : f.advance) + key)) });
  return (
    <Card id="fallbackBox">
      <CardContent className="space-y-4">
        <ToggleGroup
          value={f.day === null ? [] : [String(f.day)]}
          onValueChange={(v) => { if (v.length) flow.editFallback({ day: Number(v[v.length - 1]) }); }}
          className="grid w-full grid-cols-3"
        >
          {DAYS.map(([value, key]) => (
            <ToggleGroupItem key={value} value={value} data-day={value} variant="outline"
              className="h-auto py-3 text-base">
              <L k={key} lang={lang} />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="flex items-center justify-between gap-3">
          <L k="overtime" lang={lang} />
          <div className="flex items-center gap-3">
            <Button variant="outline" size="icon" className="size-11" aria-label="Less overtime" onClick={() => flow.editFallback({ ot: Math.max(0, f.ot - 1) })}><Minus aria-hidden /></Button>
            <output className="min-w-8 text-center font-heading text-2xl font-bold">{f.ot}</output>
            <Button variant="outline" size="icon" className="size-11" aria-label="More overtime" onClick={() => flow.editFallback({ ot: Math.min(12, f.ot + 1) })}><Plus aria-hidden /></Button>
          </div>
        </div>
        <label className="flex items-center justify-between gap-3">
          <L k="advance" lang={lang} />
          <Input id="advInput" inputMode="numeric" value={f.advance}
            onChange={(e) => flow.editFallback({ advance: e.target.value.replace(/\D/g, '') })}
            className="h-12 w-36 text-right text-2xl md:text-2xl" />
        </label>
        <div className="grid grid-cols-3 gap-2">
          {KEYS.map((key) => <Button key={key} variant="outline" className="h-12 text-xl" onClick={() => press(key)}>{key}</Button>)}
        </div>
        <Button id="fallbackSave" onClick={flow.saveFallback} className="h-auto w-full py-3 text-lg font-bold"><L k="save" lang={lang} /></Button>
      </CardContent>
    </Card>
  );
}

/** Typing works wherever voice does not. */
export function TypeBox({ state, lang, flow }: { state: FlowState; lang: Lang; flow: Flow }) {
  const [text, setText] = useState('');
  // A sentence that was heard but not understood lands here to be corrected.
  useEffect(() => { if (state.typeOpen && state.heard) setText(state.heard); }, [state.heard, state.typeOpen]);
  return (
    <Collapsible open={state.typeOpen} onOpenChange={flow.setTypeOpen}>
      <CollapsibleTrigger id="typeToggle" className="flex items-center gap-2 font-bold">
        <ChevronDown className="size-5 in-data-panel-open:rotate-180" aria-hidden />
        <L k="typeInstead" lang={lang} className="items-start text-left" />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 pt-3">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setText(''); void flow.submitText(text); }}>
          <Input id="typeInput" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Full day today, two hours overtime, 200 advance" className="h-12 flex-1" />
          <Button type="submit" className="h-12 px-4"><L k="send" lang={lang} /></Button>
        </form>
        <div>
          <L k="examples" lang={lang} className="items-start font-bold" />
          <ul className="mt-1 space-y-1">
            {I18N[lang].examples.map((example) => (
              <li key={example}>
                <button type="button" className="text-left text-base underline decoration-lavender decoration-4 underline-offset-4" onClick={() => setText(example)}>{example}</button>
              </li>
            ))}
          </ul>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
