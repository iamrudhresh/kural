import { Play } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LABELS } from '@/lib/i18n';
import { totals } from '@/lib/ledger';
import type { AppData, Lang } from '@/lib/types';
import { rupees, type Flow } from '../controller';
import { L } from './label';

/** The current job and what is owed on it. */
export function JobSummary({ data, lang, flow }: { data: AppData; lang: Lang; flow: Flow }) {
  const job = data.jobs.find((j) => j.id === data.activeJobId);
  const index = lang === 'ta' ? 0 : 1;

  if (!job) {
    return (
      <Card>
        <CardContent className="space-y-3">
          <L k="noJobYet" lang={lang} className="text-lg text-muted-foreground" />
          <Button data-demo onClick={flow.loadDemo} className="h-auto w-full bg-accent py-3 text-lg font-bold text-accent-foreground hover:bg-accent/85">
            <L k="demoStart" lang={lang} />
          </Button>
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
              <div className="text-2xl font-bold">{job.maistry || '?'}</div>
              <div className="text-muted-foreground">{job.site}</div>
            </div>
            <div className="text-2xl font-extrabold text-primary">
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
            {data.jobs.length > 1 && (
              <select
                aria-label="Job"
                value={job.id}
                onChange={(e) => flow.selectJob(e.target.value)}
                className="ml-auto h-9 rounded-lg border border-input bg-card px-2 text-base"
              >
                {data.jobs.map((j) => <option key={j.id} value={j.id}>{j.maistry || '?'}</option>)}
              </select>
            )}
          </div>
        </CardContent>
      </Card>

      {/* The amount due is what the worker came to check, so it leads. */}
      <div id="totals" className="grid grid-cols-3 gap-2">
        <div className="total due col-span-3 rounded-2xl border-b-6 border-accent bg-primary p-3 text-center text-primary-foreground">
          <div className="num text-5xl font-extrabold tabular-nums">{rupees(t.due)}</div>
          <L k="due" lang={lang} className="text-base" />
        </div>
        {small.map(([key, value]) => (
          <div key={key} className="total rounded-xl bg-card p-2 text-center ring-1 ring-foreground/10">
            <div className="num text-xl font-bold tabular-nums">{value}</div>
            <L k={key} lang={lang} className="text-sm text-muted-foreground" />
          </div>
        ))}
      </div>
    </>
  );
}
