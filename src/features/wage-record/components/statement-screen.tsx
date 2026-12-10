'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Play, Printer, ShieldAlert, ShieldCheck, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { I18N, LABELS, type LabelKey } from '@kural/core';
import { checkEntries, checkJobTerms, maistryRecordings, recordingCount, rowHasRecording, statementRows, totals } from '@kural/core';
import { cn } from '@/lib/utils';
import type { Job, Lang } from '@kural/core';
import { rupees, type Flow, type FlowState } from '../controller';
import { dateTime, day } from '../format';
import { L } from './label';
import { SealPanel, type SealState } from './seal-panel';
import { Certificate } from './certificate';
import { PrintedSeal } from '@/components/printed-seal';
import { useCountersignatures } from './use-countersignatures';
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
  const countersigned = useCountersignatures(job, state.data.chain);
  const [seal, setSeal] = useState<SealState>(
    chain.length ? { kind: 'checking' } : { kind: 'unsealed' },
  );
  const [anchoring, setAnchoring] = useState(false);
  const [certificate, setCertificate] = useState(false);
  /** The row waiting for a second tap, so one slip cannot take a day off. */
  const [wrong, setWrong] = useState<string | null>(null);
  const saveCopy = async () => {
    const bundle = await flow.exportBundle();
    const name = `kural-saatchi-record-${bundle.exportedAt.slice(0, 10)}.json`;
    const file = new File([JSON.stringify(bundle)], name, { type: 'application/json' });
    // Share to WhatsApp or Drive where the phone allows it, otherwise download.
    if (navigator.canShare?.({ files: [file] })) {
      try {
        return await navigator.share({ files: [file], title: name });
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(file);
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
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
  if (certificate) return <Certificate chain={chain} keys={flow.publicKeys()} workerName={state.data.workerName} onBack={() => setCertificate(false)} />;
  const rows = statementRows(job, state.data.entries);
  const t = totals(job, state.data.entries);
  const voices = maistryRecordings(state.data.jobs, job);
  const withdrawn = state.data.entries.filter((e) => e.jobId === job.id && e.status === 'replaced');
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
  // A blank cell under the Voice heading is ambiguous between "this row has no
  // recording" and "playback is broken". Say which, on screen and on paper.
  const noRecording = (
    <span className="text-muted-foreground">—<span className="sr-only">{both('noRec')}</span></span>
  );
  // Both of these read the chain, not Entry.hasAudio. See sealedAudioOf().
  const recordings = recordingCount(job, state.data.entries, chain);
  const hasRecording = (r: { seq: number | null; hasAudio: boolean }) => rowHasRecording(r, chain);
  // From the sealed record where there is one, so editing storage cannot turn a
  // wrong figure into a confirmation.
  const spoken = [...chain].reverse().find((r) => {
    const p = r.payload as { by?: string; jobId?: string };
    return p.by === 'maistry' && p.jobId === job.id;
  });
  const rateCheck = (spoken?.payload as { rateCheck?: Job['maistryRateCheck'] } | undefined)?.rateCheck ?? job.maistryRateCheck;
  const RATE_CHECK = {
    matches: 'the words state the agreed rate',
    differs: 'the words state a DIFFERENT amount',
    unheard: 'the amount was not made out',
  };
  const meta: [string, React.ReactNode][] = [
    ['Worker (name as typed) / தொழிலாளி', state.data.workerName || '________________'],
    ['Maistry / மேஸ்திரி', job.maistry || '?'],
    ['Site / சைட்', job.site || '—'],
    ['Agreed wage / ஒப்புக்கொண்ட சம்பளம்', terms.status === 'mismatch'
      ? <span key="w" className="font-semibold text-destructive">{rupees(job.rate)} per day — DOES NOT MATCH the sealed rate of {rupees(terms.sealed.rate)}. See the seal panel below.</span>
      : `${rupees(job.rate)} per day, from ${dateTime(job.createdAt)}${terms.status === 'match' ? ', sealed' : ', not sealed'}`],
    ['Maistry phone (code confirmed)', job.maistryPhone
      ? `${maskPhone(job.maistryPhone)} — ${maistryOk === false ? 'signature does NOT check out'
        : attestation?.attestation.delivery === 'sms' ? 'confirmed by a code sent by SMS'
        : 'code was shown on this screen, NOT sent: this does not show he holds the number'}`
      : 'Not confirmed by code'],
    ['Maistry voice confirmation', job.confirmAudioId
      ? <span key="c" className={cn('flex items-center gap-2', rateCheck === 'differs' && 'font-semibold text-destructive')}>
          Recorded {job.confirmedAt ? dateTime(job.confirmedAt) : ''} — {rateCheck ? RATE_CHECK[rateCheck] : 'words not checked'} {play(job.confirmAudioId)}
        </span>
      : 'Not recorded'],
    ['Signed on their own phone / அவங்க போன்ல', countersigned.length
      ? <div key="cs" className="space-y-1">
          {countersigned.map((s) => (
            <p key={s.seq} className={cn(s.verdict === 'refuse' && 'font-semibold text-destructive')}>
              {s.role === 'witness' ? 'Witness' : 'Maistry'} {s.verdict === 'agree' ? 'AGREED' : 'REFUSED'}, {dateTime(Date.parse(s.at))} (their clock), key {s.keyId}
              {!s.valid && <b className="text-destructive"> — does NOT cover the terms shown here</b>}
            </p>
          ))}
          <p className="text-xs text-muted-foreground">A second phone signed. This does not show who held it.</p>
        </div>
      : 'Not signed on a second phone'],
  ];

  return (
    <main id="viewStatement" className="mx-auto w-full max-w-3xl space-y-3 p-4 print:max-w-none print:p-0">
      <div className="grid grid-cols-2 gap-3 print:hidden">
        <Button id="backBtn" variant="outline" onClick={flow.back} className="h-auto py-2.5"><ArrowLeft aria-hidden /><L k="back" lang={lang} /></Button>
        <Button id="printBtn" onClick={() => window.print()} className="h-auto py-2.5"><Printer aria-hidden /><L k="print" lang={lang} /></Button>
      </div>
      <div className="grid grid-cols-2 gap-3 print:hidden">
        <Button id="copyBtn" variant="outline" onClick={() => void saveCopy()} className="h-auto py-2.5">Save a copy / நகல் சேமி</Button>
        <Button id="certBtn" variant="outline" onClick={() => setCertificate(true)} className="h-auto py-2.5">Section 63 draft</Button>
      </div>
      <p className="text-xs text-muted-foreground print:hidden">The copy holds your recordings and the maistry&apos;s number. Send it only to someone you trust. It can be checked at /verify.</p>
      <label className="block text-sm print:hidden">
        Worker&apos;s name / உங்கள் பெயர்
        <input
          id="workerName"
          className="mt-1 w-full rounded-xl border bg-background px-3 py-2"
          value={state.data.workerName ?? ''}
          onChange={(e) => flow.setWorkerName(e.target.value)}
        />
      </label>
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
            entries={checkEntries(state.data.entries, chain)}
            maistry={
              job.maistryPhone && attestation
                ? {
                    phone: job.maistryPhone,
                    verifiedAt: attestation.attestation.verifiedAt,
                    serverKeyId: attestation.keyId,
                    verified: maistryOk === true,
                    delivery: attestation.attestation.delivery,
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
                re-signing it, and see what the check says. These 19 days carry no recordings:
                no worker&apos;s voice was invented to fill the {ta('voice')} / {LABELS.voice[2]}{' '}
                column. Save one spoken entry and it fills in.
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
          {voices.length > 1 && (
            <section className="text-sm print:hidden">
              <h2 className="font-bold">இதே பெயரில் உள்ள குரல்கள் / Recordings under the name {job.maistry}</h2>
              <p className="text-muted-foreground">Listen and judge for yourself. The app does not compare voices.</p>
              <ul className="flex flex-wrap gap-3">
                {voices.map((j) => (
                  <li key={j.id} className="flex items-center gap-1">
                    {j.site || '—'}{j.confirmedAt ? `, ${day(new Date(j.confirmedAt))}` : ''} {play(j.confirmAudioId!)}
                  </li>
                ))}
              </ul>
            </section>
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
                  <TableCell>
                    {day(r.date)}
                    <button
                      type="button"
                      className={cn('block text-xs underline print:hidden', wrong === r.id ? 'font-bold text-destructive' : 'text-muted-foreground')}
                      onClick={() => {
                        if (wrong !== r.id) return setWrong(r.id);
                        setWrong(null);
                        void flow.withdrawEntry(r.id);
                      }}
                    >
                      {wrong === r.id ? 'ஆமா, தவறு / Yes, remove' : 'தவறா? / Wrong?'}
                    </button>
                  </TableCell>
                  <TableCell className="whitespace-normal">{r.day === null ? both(r.status === 'to_check' ? 'toCheck' : 'adv') : `${I18N.ta.day[r.day]} / ${DAY_EN[r.day]}`}</TableCell>
                  <TableCell>{r.overtime || ''}</TableCell>
                  <TableCell>{r.earned ? rupees(r.earned) : ''}</TableCell>
                  <TableCell>{r.advance ? rupees(r.advance) : ''}</TableCell>
                  <TableCell>{rupees(r.runningDue)}</TableCell>
                  <TableCell>
                    {hasRecording(r)
                      ? <>{play(r.id)}<span className="hidden print:inline">✓</span></>
                      : noRecording}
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
          {withdrawn.length > 0 && (
            <section className="text-sm">
              <h2 className="font-bold">நீக்கியவை (அழிக்கவில்லை) / Marked wrong by the worker, kept</h2>
              <ul>
                {withdrawn.map((e) => (
                  <li key={e.id} className="flex items-center gap-2 text-muted-foreground">
                    <s>{day(new Date(e.at))} · {flow.describeEntry(e)}</s>
                    {e.hasAudio && play(e.id)}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="due-line rounded-2xl bg-forest px-4 py-3 text-2xl text-cream print:bg-transparent print:px-0 print:text-foreground">{ta('due')} / Amount due: <b>{rupees(t.due)}</b></p>
          <p className="text-sm text-muted-foreground">Spoken entries are read back to the worker before saving. Where a voice recording is marked, it is kept on the worker&apos;s phone with date and time. Corrected entries are never deleted.</p>
          {/* Say it in words. The column is the claim, so leaving every cell
              blank lets paper imply recordings exist when none do. */}
          {recordings === 0
            ? <p className="text-sm text-muted-foreground">No row on this statement carries a recording. Every row is marked <span aria-hidden>—</span> in the {ta('voice')} / {LABELS.voice[2]} column, and the wages here rest on the signed record alone.</p>
            : <p className="text-sm text-muted-foreground">{recordings} of {rows.length} rows carry a recording kept on this phone.</p>}
          <PrintedSeal chain={chain} />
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
