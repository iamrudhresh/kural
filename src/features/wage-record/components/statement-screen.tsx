import { ArrowLeft, Play, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { I18N, LABELS, type LabelKey } from '@kural/core';
import { statementRows, totals } from '@kural/core';
import { cn } from '@/lib/utils';
import type { Lang } from '@kural/core';
import { rupees, type Flow, type FlowState } from '../controller';
import { dateTime, day } from '../format';
import { L } from './label';

// The statement is for the maistry and the labour officer:
// always Tamil and English, whichever language the worker speaks.
const ta = (k: LabelKey) => LABELS[k][0];
const both = (k: LabelKey) => `${ta(k)} / ${LABELS[k][2]}`;
const DAY_EN: Record<number, string> = { 1: 'Full', 0.5: 'Half', 0: 'None' };
const COLUMNS: LabelKey[] = ['date', 'work', 'ot', 'wage', 'adv', 'running', 'voice'];

export function StatementScreen({ state, lang, flow }: { state: FlowState; lang: Lang; flow: Flow }) {
  const job = state.data.jobs.find((j) => j.id === state.data.activeJobId);
  if (!job) return null;
  const rows = statementRows(job, state.data.entries);
  const t = totals(job, state.data.entries);
  const play = (id: string) => (
    <Button size="icon-sm" variant="secondary" className="print:hidden" aria-label="Play recording" onClick={() => flow.playClip(id)}><Play aria-hidden /></Button>
  );
  const meta: [string, React.ReactNode][] = [
    ['Maistry / மேஸ்திரி', job.maistry || '?'],
    ['Site / சைட்', job.site || '—'],
    ['Agreed wage / ஒப்புக்கொண்ட சம்பளம்', `${rupees(job.rate)} per day, from ${dateTime(job.createdAt)}`],
    ['Maistry voice confirmation', job.confirmed ? <span key="c" className="flex items-center gap-2">Recorded {job.confirmedAt ? dateTime(job.confirmedAt) : ''} {job.confirmAudioId && play(job.confirmAudioId)}</span> : 'Not recorded'],
  ];

  return (
    <main id="viewStatement" className="mx-auto w-full max-w-3xl space-y-3 p-4 print:max-w-none print:p-0">
      <div className="grid grid-cols-2 gap-3 print:hidden">
        <Button id="backBtn" variant="outline" onClick={flow.back} className="h-auto py-2.5"><ArrowLeft aria-hidden /><L k="back" lang={lang} /></Button>
        <Button id="printBtn" onClick={() => window.print()} className="h-auto py-2.5"><Printer aria-hidden /><L k="print" lang={lang} /></Button>
      </div>
      <Card id="statement" className="print:border-0">
        <CardContent className="space-y-4">
          <div>
            <h1 className="font-serif text-3xl">{I18N.ta.name}<span className="block text-2xl">Wage statement</span></h1>
            <p className="text-sm text-muted-foreground">கூலி கணக்கு · Generated {new Date().toLocaleString('en-IN')}</p>
          </div>
          <Table>
            <TableBody>
              {meta.map(([name, value]) => (
                <TableRow key={name}>
                  <TableHead className="w-2/5 whitespace-normal bg-muted">{name}</TableHead>
                  <TableCell className="whitespace-normal">{value}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Table className="min-w-xl">
            <TableHeader className="bg-lavender">
              <TableRow className="hover:bg-lavender">
                {COLUMNS.map((k) => <TableHead key={k} className="text-xs whitespace-normal">{both(k)}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} className={cn(r.status === 'to_check' && 'bg-marigold/20')}>
                  <TableCell>{day(r.date)}</TableCell>
                  <TableCell className="whitespace-normal">{r.day === null ? both(r.status === 'to_check' ? 'toCheck' : 'adv') : `${I18N.ta.day[r.day]} / ${DAY_EN[r.day]}`}</TableCell>
                  <TableCell>{r.overtime || ''}</TableCell>
                  <TableCell>{r.earned ? rupees(r.earned) : ''}</TableCell>
                  <TableCell>{r.advance ? rupees(r.advance) : ''}</TableCell>
                  <TableCell>{rupees(r.runningDue)}</TableCell>
                  <TableCell>
                    {r.hasAudio && <>{play(r.id)}<span className="hidden print:inline">✓</span></>}
                    {r.place && <small className="ml-1">{r.place.lat},{r.place.lon}</small>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Total</TableCell>
                <TableCell>{t.days} days</TableCell>
                <TableCell>{t.otHours} h</TableCell>
                <TableCell>{rupees(t.earned)}</TableCell>
                <TableCell>{rupees(t.received)}</TableCell>
                <TableCell className="font-extrabold">{rupees(t.due)}</TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          </Table>
          <p className="due-line rounded-2xl bg-forest px-4 py-3 text-2xl text-cream print:bg-transparent print:px-0 print:text-foreground">{ta('due')} / Amount due: <b>{rupees(t.due)}</b></p>
          <p className="text-sm text-muted-foreground">Spoken entries are read back to the worker before saving. Where a voice recording is marked, it is kept on the worker&apos;s phone with date and time. Corrected entries are never deleted.</p>
        </CardContent>
      </Card>
    </main>
  );
}
