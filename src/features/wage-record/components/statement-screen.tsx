'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Play, Printer, ShieldAlert, ShieldCheck, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { I18N, LABELS, type LabelKey } from '@kural/core';
import { checkJobTerms, statementRows, totals } from '@kural/core';
import { cn } from '@/lib/utils';
import type { Lang } from '@kural/core';
import { rupees, type Flow, type FlowState } from '../controller';
import { dateTime, day } from '../format';
import { L } from './label';
import { SealPanel, type SealState } from './seal-panel';
import { maskPhone, verifyAttestation } from '@kural/evidence';
import { termsDigest } from '@/lib/attest-client';

// The statement is for the maistry and the labour officer:
// always Tamil and English, whichever language the worker speaks.
const ta = (k: LabelKey) => LABELS[k][0];
const both = (k: LabelKey) => `${ta(k)} / ${LABELS[k][2]}`;
const DAY_EN: Record<number, string> = { 1: 'Full', 0.5: 'Half', 0: 'None' };
const COLUMNS: LabelKey[] = ['date', 'work', 'ot', 'wage', 'adv', 'running', 'voice'];

export function StatementScreen({ state, lang, flow }: { state: FlowState; lang: Lang; flow: Flow }) {
  const job = state.data.jobs.find((j) => j.id === state.data.activeJobId);

  const chain = state.data.chain ?? [];
  const [seal, setSeal] = useState<SealState>(
    chain.length ? { kind: 'checking' } : { kind: 'unsealed' },
  );
  const [anchoring, setAnchoring] = useState(false);
  // Re-check the maistry attestation here rather than trusting a stored flag:
  // a boolean saved next to the thing it describes proves nothing.
  const [maistryOk, setMaistryOk] = useState<boolean | null>(null);

  const check = useCallback(async () => {
    if (!chain.length) return setSeal({ kind: 'unsealed' });
    setSeal({ kind: 'checking' });
    const verdict = await flow.verify();
    setSeal(verdict ? { kind: 'checked', verdict } : { kind: 'unsealed' });
  }, [chain.length, flow]);

  // Check on arrival: a statement that shows wages without saying whether they
  // are still intact is the thing we are trying not to be.
  useEffect(() => { void check(); }, [check]);

  const attestation = job?.maistryAttestation ?? null;
  const serverKey = job?.maistryKey ?? null;
  const termsFor = job ?? null;
  useEffect(() => {
    let live = true;
    if (!attestation || !serverKey || !termsFor) return setMaistryOk(null);
    void (async () => {
      const bind = await termsDigest(termsFor);
      const ok = await verifyAttestation(attestation, serverKey, bind);
      if (live) setMaistryOk(ok);
    })();
    return () => { live = false; };
  }, [attestation, serverKey, termsFor]);

  if (!job) return null;
  const rows = statementRows(job, state.data.entries);
  const t = totals(job, state.data.entries);
  // Every number in `t` is days x job.rate. This is the only thing that says
  // whether that rate is the one that was agreed to and sealed.
  const terms = checkJobTerms(job, chain);
  const verdict = seal.kind === 'checked' ? seal.verdict : null;
  // An intact record carries an EMPTY problems array, which is truthy. Returning
  // it would paint every sealed row as broken — so collapse empty to null.
  const problemsFor = (seq: number | null) => {
    if (seq === null || !verdict) return null;
    const problems = verdict.records[seq]?.problems;
    return problems && problems.length > 0 ? problems : null;
  };
  const play = (id: string) => (
    <Button size="icon-sm" variant="secondary" className="print:hidden" aria-label="Play recording" onClick={() => flow.playClip(id)}><Play aria-hidden /></Button>
  );
  const meta: [string, React.ReactNode][] = [
    ['Maistry / மேஸ்திரி', job.maistry || '?'],
    ['Site / சைட்', job.site || '—'],
    ['Agreed wage / ஒப்புக்கொண்ட சம்பளம்', terms.status === 'mismatch'
      ? <span key="w" className="font-semibold text-destructive">{rupees(job.rate)} per day — DOES NOT MATCH the sealed rate of {rupees(terms.sealed.rate)}. See the seal panel below.</span>
      : `${rupees(job.rate)} per day, from ${dateTime(job.createdAt)}${terms.status === 'match' ? ', sealed' : ', not sealed'}`],
    ['Maistry phone (code confirmed)', job.maistryPhone
      ? `${maskPhone(job.maistryPhone)} — ${maistryOk === false ? 'signature does NOT check out' : 'confirmed by code'}`
      : 'Not confirmed by code'],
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
          <SealPanel
            state={seal}
            anchor={flow.anchorFor(0)}
            keys={flow.publicKeys()}
            chainLength={chain.length}
            onVerify={() => void check()}
            terms={terms}
            maistry={
              job.maistryPhone && attestation
                ? {
                    phone: job.maistryPhone,
                    verifiedAt: attestation.attestation.verifiedAt,
                    serverKeyId: attestation.keyId,
                    verified: maistryOk === true,
                  }
                : null
            }
            anchoring={anchoring}
            onAnchor={async () => {
              setAnchoring(true);
              await flow.anchorNow();
              setAnchoring(false);
              void check();
            }}
          />
          {flow.canTamper() && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-marigold bg-marigold/10 p-3 text-sm print:hidden">
              <Wrench aria-hidden className="size-4 shrink-0" />
              <p className="flex-1">
                <b>Example data.</b> Change a saved amount behind the app&apos;s back, without
                re-signing it, and see what the check says.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => { if (flow.demoTamper()) void check(); }}
              >
                Alter a record
              </Button>
            </div>
          )}
          <Table className="min-w-xl">
            <TableHeader className="bg-lavender">
              <TableRow className="hover:bg-lavender">
                {COLUMNS.map((k) => <TableHead key={k} className="text-xs whitespace-normal">{both(k)}</TableHead>)}
                <TableHead className="text-xs whitespace-normal">சீல் / Seal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow
                  key={r.id}
                  className={cn(
                    r.status === 'to_check' && 'bg-marigold/20',
                    problemsFor(r.seq) && 'bg-destructive/10',
                  )}
                >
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
                  <TableCell className="whitespace-normal">{sealCell(r.seq, problemsFor(r.seq), chain)}</TableCell>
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

/** One row's seal state, in as few characters as a printed column allows. */
function sealCell(
  seq: number | null,
  problems: string[] | null,
  chain: { hash: string }[],
) {
  if (seq === null) return <span className="text-xs text-muted-foreground">—</span>;
  const hash = chain[seq]?.hash;
  return (
    <span className="flex items-start gap-1 text-xs">
      {problems ? (
        <ShieldAlert aria-hidden className="size-3.5 shrink-0 text-destructive" />
      ) : (
        <ShieldCheck aria-hidden className="size-3.5 shrink-0 text-forest" />
      )}
      <span className="font-mono">
        #{seq}
        {hash && <span className="block text-muted-foreground">{hash.slice(0, 8)}</span>}
        {problems && <span className="block font-sans font-semibold text-destructive">{problems.join('; ')}</span>}
      </span>
    </span>
  );
}
