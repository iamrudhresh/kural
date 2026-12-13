import { PenLine, Phone, Play } from 'lucide-react';
import { useCountersignatures } from './use-countersignatures';
import { standingOf } from '@/lib/countersign';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useState } from 'react';
import { LABELS } from '@kural/core';
import { maskPhone } from '@kural/evidence';
import { totals } from '@kural/core';
import type { AppData, Lang } from '@kural/core';
import { rupees, type Flow } from '../controller';
import { nativeRupees } from '@/lib/flow/native-num';
import { DuesPanel } from './dues-panel';
import { L } from './label';

/** The current job and what is owed on it. */
export function JobSummary({ data, lang, flow, canAttest = false }: {
  data: AppData;
  lang: Lang;
  flow: Flow;
  /** False when the server has no signing key, so the step cannot work. */
  canAttest?: boolean;
}) {
  const job = data.jobs.find((j) => j.id === data.activeJobId);
  const index = lang === 'ta' ? 0 : lang === 'hi' ? 1 : 2;
  const [restoreError, setRestoreError] = useState('');
  const signed = standingOf(useCountersignatures(job, data.chain), 'maistry');

  if (!job) {
    return (
      <Card>
        <CardContent className="space-y-3">
          <L k="noJobYet" lang={lang} className="text-lg text-muted-foreground" />
          <Button data-demo onClick={flow.loadDemo} variant="voice" className="h-auto w-full py-3 text-lg font-bold shadow-hard-sm">
            <L k="demoStart" lang={lang} />
          </Button>
          <label className="block text-sm">
            {index === 0 ? 'பழைய நகலை திரும்ப கொண்டு வா' : index === 1 ? 'पुरानी कॉपी वापस लाएँ' : 'Restore a saved copy'}
            <input
              id="restoreFile"
              type="file"
              accept="application/json,.json"
              className="mt-1 block w-full text-sm"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) setRestoreError((await flow.restore(await file.text())) ?? '');
              }}
            />
          </label>
          {restoreError && <p role="alert" className="text-sm text-destructive">{restoreError}</p>}
        </CardContent>
      </Card>
    );
  }

  const t = totals(job, data.entries);
  const small = [
    ['days', t.days],
    ['earned', rupees(t.earned)],
    ['received', rupees(t.received)],
  ] as const;

  return (
    <>
      <Card>
        <CardContent className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-serif text-3xl">{job.maistry || '?'}</div>
              <div className="text-muted-foreground">{job.site}</div>
            </div>
            <div className="font-heading text-2xl font-bold">
              {rupees(job.rate)}
              <span className="text-sm font-normal text-muted-foreground">{LABELS.perDay[index]}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={job.confirmed ? 'secondary' : 'outline'} className="h-7 text-sm">
              {LABELS[job.confirmed ? 'confirmed' : 'notConfirmed'][index]}
            </Badge>
            {job.confirmAudioId && (
              <Button size="icon" variant="secondary" aria-label="Play the maistry's voice" onClick={() => flow.playClip(job.confirmAudioId!)}>
                <Play aria-hidden />
              </Button>
            )}
            {job.maistryPhone ? (
              <Badge variant="secondary" className="h-7 text-sm">
                {LABELS.phoneBound[index]} {maskPhone(job.maistryPhone)}
              </Badge>
            ) : canAttest ? (
              <Button size="sm" variant="outline" className="h-7" onClick={() => flow.openOtp(job.id)}>
                <Phone aria-hidden className="size-3.5" />
                {LABELS.bindPhone[index]}
              </Button>
            ) : null}
            {signed && (
              <Badge variant={signed === 'agree' ? 'secondary' : 'destructive'} className="h-7 text-sm">
                {signed === 'agree' ? 'Signed on their phone' : signed === 'refuse' ? 'Refused on their phone' : 'Phones disagree: see statement'}
              </Badge>
            )}
            <Button id="countersignBtn" size="sm" variant="outline" className="h-7" onClick={() => flow.openCountersign(job.id, 'maistry')}>
              <PenLine aria-hidden className="size-3.5" />
              {index === 0 ? 'அவங்க போன்ல கையெழுத்து' : 'उनके फ़ोन पर साइन'}
            </Button>
            <Button id="witnessBtn" size="sm" variant="outline" className="h-7" onClick={() => flow.openCountersign(job.id, 'witness')}>
              {index === 0 ? 'சாட்சி கையெழுத்து' : 'गवाह के साइन'}
            </Button>
            {data.jobs.length > 1 && (
              <select
                aria-label="Job"
                value={job.id}
                onChange={(e) => flow.selectJob(e.target.value)}
                className="ml-auto h-9 rounded-xl border-2 border-input bg-card px-2 text-base"
              >
                {data.jobs.map((j) => <option key={j.id} value={j.id}>{j.maistry || '?'}</option>)}
              </select>
            )}
          </div>
        </CardContent>
      </Card>

      {/* The amount due is what the worker came to check, so it leads. */}
      <div id="totals" className="overflow-hidden rounded-3xl border-2 border-foreground bg-card shadow-hard">
        <div className="total due bg-forest px-3 py-5 text-center text-cream">
          <div className="num font-serif text-6xl tabular-nums">{rupees(t.due)}</div>
          {nativeRupees(t.due, lang) && <div className="mt-1 font-heading text-2xl" lang={lang}>{nativeRupees(t.due, lang)}</div>}
          <L k="due" lang={lang} className="mt-1 text-lg text-lavender" />
        </div>
        <div className="grid grid-cols-3 divide-x-2 divide-foreground border-t-2 border-foreground">
          {small.map(([key, value]) => (
            <div key={key} className="total px-1 py-3 text-center">
              <div className="num font-heading text-xl font-bold tabular-nums">{value}</div>
              <L k={key} lang={lang} className="text-sm text-muted-foreground" />
            </div>
          ))}
        </div>
      </div>
      <DuesPanel lang={lang} due={t.due} days={t.days} maistry={job.maistry ?? ""} site={job.site ?? ""} />
    </>
  );
}
