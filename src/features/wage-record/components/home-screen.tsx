'use client';

import { Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { hasEntryOn } from '@kural/core';
import { cn } from '@/lib/utils';
import type { Lang } from '@kural/core';
import type { SpeechMode } from '@kural/core';
import type { Flow, FlowState } from '../controller';
import { dateTime } from '../format';
import { FallbackPad, MaistryCard, TypeBox } from './helpers';
import { JobSummary } from './job-summary';
import { L } from './label';
import { MicPanel } from './mic-panel';

function Recent({ state, lang, flow }: { state: FlowState; lang: Lang; flow: Flow }) {
  const entries = state.data.entries
    .filter((e) => e.jobId === state.data.activeJobId)
    .sort((a, b) => b.at - a.at)
    .slice(0, 8);
  return (
    <section>
      <h2 className="mb-2 flex items-baseline gap-2 font-serif text-2xl"><L k="recent" lang={lang} className="items-start [&>[lang=en]]:font-sans" /></h2>
      <ul id="recent" className="divide-y overflow-hidden rounded-2xl border-2 border-foreground bg-card">
        {entries.length === 0 && <li className="p-3 text-muted-foreground">—</li>}
        {entries.map((e) => (
          <li key={e.id} className={cn('flex items-center justify-between gap-2 p-3', e.status === 'replaced' && 'line-through opacity-50')}>
            <div>
              <div className="text-sm text-muted-foreground">{dateTime(e.at)}</div>
              <div>{flow.describeEntry(e)}</div>
            </div>
            <div className="flex items-center gap-1.5">
              {e.status === 'replaced' && <Badge variant="outline"><L k="replaced" lang={lang} /></Badge>}
              {e.status === 'to_check' && <Badge className="bg-marigold text-foreground"><L k="toCheck" lang={lang} /></Badge>}
              {e.hasAudio && (
                <Button size="icon" variant="secondary" aria-label="Play recording" onClick={() => flow.playClip(e.id)}><Play aria-hidden /></Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ResetButton({ lang, flow }: { lang: Lang; flow: Flow }) {
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger id="resetBtn" render={<Button variant="destructive" className="h-auto py-2.5" />}>
        <L k="reset" lang={lang} />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle><L k="resetAsk" lang={lang} /></AlertDialogTitle>
          <AlertDialogDescription render={<div />}><L k="resetInfo" lang={lang} /></AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-auto py-2"><L k="keep" lang={lang} /></AlertDialogCancel>
          <AlertDialogAction id="resetConfirm" variant="destructive" className="h-auto py-2" onClick={() => { setOpen(false); void flow.reset(); }}>
            <L k="reset" lang={lang} />
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function HomeScreen({ state, lang, flow }: { state: FlowState; lang: Lang; flow: Flow }) {
  const [ai, setAi] = useState<boolean | null>(null);
  // Whether this deployment holds a key to vouch for a phone number. When it
  // does not, the step is hidden rather than offered and then refused.
  const [canAttest, setCanAttest] = useState(false);
  useEffect(() => {
    fetch('/api/config')
      .then((r) => r.json())
      .then((c) => { setAi(Boolean(c.ai)); setCanAttest(Boolean(c.attestation)); })
      .catch(() => {});
  }, []);

  const jobId = state.data.activeJobId;
  const needsToday = Boolean(jobId) && state.mode === 'idle' && !state.todayDismissed
    && !hasEntryOn(state.data.entries, jobId!, Date.now());
  const speechMode = state.data.speechMode || (lang === 'hi' ? 'hi' : lang === 'en' ? 'en' : 'ta');
  const speechChoices: { code: SpeechMode; label: string; native: string }[] = [
    { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
    { code: 'ta-en', label: 'Tanglish', native: 'தமிழ் + English' },
    { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
    { code: 'hi-en', label: 'Hinglish', native: 'हिन्दी + English' },
    { code: 'en', label: 'English', native: 'English' },
  ];

  return (
    <main id="viewHome" className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4 pb-10">
      <JobSummary data={state.data} lang={lang} flow={flow} canAttest={canAttest} />

      <section aria-labelledby="speechModeTitle" className="rounded-2xl border-2 border-foreground bg-card p-3">
        <h2 id="speechModeTitle" className="font-bold">Spoken language / बोलने की भाषा / பேசும் மொழி</h2>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Spoken language">
          {speechChoices.map((choice) => (
            <Button key={choice.code} type="button" size="sm" variant={speechMode === choice.code ? 'default' : 'outline'}
              aria-pressed={speechMode === choice.code} onClick={() => flow.setSpeechMode(choice.code)}>
              <span>{choice.label}</span><span className="ml-1 text-xs opacity-80">{choice.native}</span>
            </Button>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">Mixed modes request code-mixed recognition when the configured speech service supports it. Always check the read-back before saving.</p>
      </section>

      {needsToday && (
        <Alert className="flex items-center justify-between gap-3 bg-marigold/30 px-4 py-3">
          <AlertDescription className="text-lg text-foreground"><L k="todayPrompt" lang={lang} className="items-start" /></AlertDescription>
          <Button id="answerToday" onClick={flow.answerToday} className="h-auto px-4 py-2"><L k="answer" lang={lang} /></Button>
        </Alert>
      )}

      <MicPanel state={state} lang={lang} flow={flow} />
      <MaistryCard state={state} lang={lang} flow={flow} />
      <FallbackPad state={state} lang={lang} flow={flow} />
      <TypeBox state={state} lang={lang} flow={flow} />
      <Recent state={state} lang={lang} flow={flow} />

      <div className="grid grid-cols-3 gap-2">
        <Button id="statementBtn" onClick={flow.openStatement} className="h-auto py-2.5"><L k="statement" lang={lang} /></Button>
        <Button id="demoBtn" variant="outline" onClick={flow.loadDemo} className="h-auto py-2.5"><L k="demo" lang={lang} /></Button>
        <ResetButton lang={lang} flow={flow} />
      </div>

      <div className="flex flex-col items-center gap-2 text-center">
        {ai !== null && <Badge variant="outline" id="aiStatus" className="h-auto border bg-card py-1 text-sm whitespace-normal"><L k={ai ? 'aiOn' : 'aiOff'} lang={lang} /></Badge>}
        {state.speechNotice && <Alert className="bg-marigold/30"><AlertDescription className="text-foreground"><L k="noSpeech" lang={lang} /></AlertDescription></Alert>}
      </div>
    </main>
  );
}
