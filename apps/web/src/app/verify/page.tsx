'use client';

// Check a record: the one on this phone, a saved copy, or two copies against
// each other. Files are read here in the browser and are never uploaded.

import { useEffect, useState } from 'react';
import { CheckCircle2, FileSearch, GitCompare, ShieldCheck, Smartphone, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BottomNav } from '@/features/flow/app-nav';
import { entryProblems, statementRows, totals } from '@kural/core';
import {
  buildBundle, checkBundle, fromBase64, holdsSeal, parsePrintedSeal, readBundle, tamperedCopy,
  type Bundle, type BundleCheck, type PrintedSeal,
} from '@/lib/bundle';
import { compareCopies, type Comparison } from '@/lib/compare';
import { browserStore } from '@/lib/store';

type Result = { bundle: Bundle; check: BundleCheck; label: string; practice?: string };

const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const dayWord = (d: unknown) => (d === 1 ? 'full day' : d === 0.5 ? 'half day' : d === 0 ? 'no work' : `${d ?? '-'} day`);
const date = (t: number | Date) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

async function readFile(file: File) {
  return readBundle(await file.text());
}

function Card({ icon, title, sub, children }: { icon: React.ReactNode; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border-2 border-foreground bg-card p-4 shadow-hard-sm">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-lavender">{icon}</span>
        <div className="min-w-0">
          <h2 className="font-heading text-lg font-bold leading-tight">{title}</h2>
          <p className="text-sm text-muted-foreground">{sub}</p>
        </div>
      </div>
      <div className="mt-3 grid gap-2">{children}</div>
    </section>
  );
}

function Verdict({ result, printed, onPractice }: { result: Result; printed: PrintedSeal | null; onPractice?: () => void }) {
  const { bundle, check } = result;
  const intact = !!check.chain?.ok && !check.rateMismatches.length && check.entries.ok;
  const badRecords = new Map<number, string[]>();
  check.chain?.records.forEach((r) => r.problems.length > 0 && badRecords.set(r.seq, r.problems));
  const changed = new Set([...check.entries.changed, ...check.entries.unsealed]);

  const play = (id: string) => {
    const clip = bundle.clips[id];
    void new Audio(URL.createObjectURL(new Blob([fromBase64(clip.base64)], { type: clip.type }))).play();
  };

  return (
    <div className="grid gap-3" aria-live="polite">
      <p className="text-xs font-semibold text-muted-foreground">{result.label}</p>
      <p className={`rounded-2xl border-2 p-3 text-lg font-bold ${intact ? 'border-forest bg-lavender/40 text-forest' : 'border-destructive text-destructive'}`}>
        {!check.chain ? 'Not sealed: nothing here can be checked'
          : check.rateMismatches.length ? `DAILY RATE CHANGED for ${check.rateMismatches.join(', ')}`
          : !check.chain.ok ? `SEAL BROKEN at ${badRecords.size} ${badRecords.size === 1 ? 'record' : 'records'}: the rest still check`
          : check.entries.ok ? `Seal intact · ${check.chain.records.length} sealed records` : 'ENTRIES DO NOT MATCH THE SEAL'}
      </p>
      {result.practice && (
        <p className="rounded-xl bg-marigold/20 p-2 text-sm">
          Practice copy: one day&apos;s advance was raised by ₹500 without the worker&apos;s key. Find the red row below.
          The record on this phone was not touched.
        </p>
      )}
      {printed && (
        <p className={`font-bold ${holdsSeal(bundle, printed) ? 'text-forest' : 'text-destructive'}`}>
          {holdsSeal(bundle, printed)
            ? `This copy holds seal #${printed.seq} from the printed statement.`
            : `This copy does NOT hold seal #${printed.seq} from the printed statement.`}
        </p>
      )}
      <ul className="grid gap-0.5 text-sm">
        {entryProblems(check.entries).map((line) => <li key={line} className={check.entries.ok ? 'font-semibold' : 'text-destructive'}>{line}</li>)}
        {check.countersignatures.map((s) => (
          <li key={s.seq} className={s.valid && s.verdict === 'agree' ? '' : 'text-destructive'}>
            {s.maistry}: {s.role} {s.verdict === 'agree' ? 'agreed' : 'refused'} on a second phone{s.valid ? '' : ' (does not cover these terms)'}
          </li>
        ))}
        <li className="text-muted-foreground">{check.recordings} voice recordings · signing key {Object.keys(bundle.data.keys ?? {}).join(', ') || 'none'}</li>
      </ul>

      {bundle.data.jobs.map((job) => {
        const rows = statementRows(job, bundle.data.entries);
        if (!rows.length) return null;
        return (
          <div key={job.id} className="overflow-hidden rounded-xl border border-border">
            <div className="flex flex-wrap items-baseline justify-between gap-1 bg-muted px-3 py-2 text-sm font-bold">
              <span>{job.maistry || '?'} · {rupees(job.rate)} a day</span>
              <span>due {rupees(totals(job, bundle.data.entries).due)}</span>
            </div>
            <ul className="divide-y divide-border text-sm">
              {rows.map((row) => {
                const entry = bundle.data.entries.find((e) => e.id === row.id);
                const problems = [...(entry?.seq !== undefined ? badRecords.get(entry.seq) ?? [] : []), ...(changed.has(row.id) ? ['differs from its seal'] : [])];
                const ok = problems.length === 0;
                return (
                  <li key={row.id} className={`flex items-center gap-2 px-3 py-1.5 ${ok ? '' : 'bg-destructive/10 font-semibold text-destructive'}`}>
                    {ok ? <CheckCircle2 className="size-4 shrink-0 text-forest" aria-label="checks" /> : <XCircle className="size-4 shrink-0" aria-label="fails" />}
                    <span className="w-14 shrink-0">{date(row.date)}</span>
                    <span className="min-w-0 flex-1">{dayWord(row.day)}{row.advance ? ` · advance ${rupees(row.advance)}` : ''}{ok ? '' : ` · ${problems.join('; ')}`}</span>
                    {bundle.clips[row.id] && <Button size="sm" variant="secondary" className="h-7" onClick={() => play(row.id)}>Play</Button>}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {onPractice && intact && (
        <Button variant="outline" onClick={onPractice}>Practice: change one day in a test copy</Button>
      )}
      <p className="text-xs text-muted-foreground">
        This proves the copy agrees with its own key. To rule out a copy rebuilt under a new key, compare the seal number
        printed on an earlier statement. The time-stamp is verifiable, not verified: it can be checked with openssl.
      </p>
    </div>
  );
}

function CompareView({ c }: { c: Comparison }) {
  const relation = c.chain.kind === 'same' ? { ok: true, text: `Same record: all ${c.chain.length} sealed records match.` }
    : c.chain.kind === 'continues' ? { ok: true, text: `Copy ${c.chain.longer.toUpperCase()} is the other copy plus ${c.chain.extra} newer sealed ${c.chain.extra === 1 ? 'record' : 'records'}. Nothing earlier was changed.` }
    : c.chain.kind === 'split' ? { ok: false, text: `The copies split at sealed record #${c.chain.at}: from there on they hold different records. Check each copy above; only one can carry the worker's seal.` }
    : { ok: false, text: 'One of the copies is not sealed, so only the days can be compared.' };
  return (
    <div className="grid gap-2 text-sm" aria-live="polite">
      <p className={`rounded-xl border-2 p-3 font-bold ${relation.ok ? 'border-forest text-forest' : 'border-destructive text-destructive'}`}>{relation.text}</p>
      {!c.sameKeys && <p className="font-semibold text-destructive">The copies were signed by different keys.</p>}
      <table className="w-full text-left">
        <thead><tr className="text-muted-foreground"><th className="py-1">Maistry</th><th>Due in A</th><th>Due in B</th></tr></thead>
        <tbody>
          {c.dues.map((d) => (
            <tr key={d.maistry} className={d.a !== d.b ? 'font-bold text-destructive' : ''}>
              <td className="py-1">{d.maistry}</td><td>{d.a === null ? '-' : rupees(d.a)}</td><td>{d.b === null ? '-' : rupees(d.b)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {c.days.length === 0 ? <p className="font-semibold text-forest">Every day matches.</p> : (
        <ul className="grid gap-1">
          {c.days.map((d) => (
            <li key={d.entryId + d.where} className="rounded-lg bg-muted px-2 py-1">
              <b>{date(d.date)} · {d.maistry}</b>{' '}
              {d.where === 'a' ? `only in A: ${d.a}` : d.where === 'b' ? `only in B: ${d.b}` : `A says ${d.a}; B says ${d.b}`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function VerifyPage() {
  const [result, setResult] = useState<Result | null>(null);
  const [original, setOriginal] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pair, setPair] = useState<{ a?: Bundle; b?: Bundle }>({});
  const [comparison, setComparison] = useState<Comparison | null>(null);
  // Set when this page was opened from the code on a printed statement.
  const [printed, setPrinted] = useState<PrintedSeal | null>(null);
  useEffect(() => setPrinted(parsePrintedSeal(window.location.hash)), []);

  const show = async (bundle: Bundle, label: string, practice?: string) => {
    const next = { bundle, check: await checkBundle(bundle), label, practice };
    setResult(next);
    if (!practice) setOriginal(next);
  };

  const checkPhone = async () => {
    setError('');
    setBusy(true);
    try {
      const data = browserStore.load();
      if (!data.jobs.length) {
        setResult(null);
        setError('Nothing is recorded on this phone yet. Record a day on Today, or load the 19-day example there, then come back.');
        return;
      }
      await show(await buildBundle(data, (id) => browserStore.getClip(id), Date.now()), 'The record on this phone');
    } finally {
      setBusy(false);
    }
  };

  const openFile = async (file?: File) => {
    setError('');
    if (!file) return;
    try {
      await show(await readFile(file), `Saved copy: ${file.name}`);
    } catch (e) {
      setResult(null);
      setError((e as Error).message);
    }
  };

  const practice = async () => {
    if (!original) return;
    const t = tamperedCopy(original.bundle);
    if (t) await show(t.bundle, 'Practice copy (in memory only)', t.entryId);
  };

  const pick = async (side: 'a' | 'b', file?: File) => {
    setError('');
    setComparison(null);
    if (!file) return;
    try {
      const bundle = await readFile(file);
      const next = { ...pair, [side]: bundle };
      setPair(next);
      if (next.a && next.b) setComparison(compareCopies(next.a, next.b));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const fileInput = 'block w-full max-w-full text-sm file:mr-3 file:rounded-lg file:border-2 file:border-foreground file:bg-card file:px-3 file:py-1.5 file:font-semibold';

  return (
    <main className="mx-auto w-full max-w-2xl space-y-4 p-4 pb-28">
      <div>
        <p className="text-sm font-semibold text-muted-foreground">Verify · சரிபார்</p>
        <h1 className="font-serif text-3xl font-bold leading-tight">Check that nobody changed a day</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every day is signed on the worker&apos;s phone and linked to the day before. Change one day and that day,
          and only that day, turns red. Files are checked here in the browser and are never uploaded.
        </p>
      </div>

      <ol className="grid gap-2 rounded-2xl bg-lavender/50 p-4 text-sm sm:grid-cols-3">
        <li><b>1. Worker</b> taps <i>Save a copy</i> or prints the statement on Today. The statement carries a seal number.</li>
        <li><b>2. Anyone</b> (maistry, union, labour officer) opens this page and chooses the copy. No account, no app.</li>
        <li><b>3. Read it</b>: green means the day is as it was sealed; red names the day that was changed.</li>
      </ol>

      <Card icon={<Smartphone className="size-5" />} title="Check the record on this phone" sub="One tap. Uses the days, the seal and the recordings stored here.">
        <Button onClick={() => void checkPhone()} disabled={busy}>{busy ? 'Checking…' : 'Check this phone'}</Button>
      </Card>

      <Card icon={<FileSearch className="size-5" />} title="Check a saved copy" sub="The file from Save a copy, sent on WhatsApp or kept on a pen drive.">
        <input id="bundleFile" className={fileInput} type="file" accept="application/json,.json" onChange={(e) => void openFile(e.target.files?.[0])} />
        {printed && !result && <p className="text-sm font-semibold">Statement seal #{printed.seq} read. Now choose the saved copy.</p>}
      </Card>

      {error && <p className="rounded-xl border-2 border-destructive p-3 text-sm text-destructive">{error}</p>}
      {result && (
        <section className="rounded-2xl border-2 border-foreground bg-card p-4">
          <h2 className="mb-2 flex items-center gap-2 font-heading text-lg font-bold"><ShieldCheck className="size-5" /> Result</h2>
          <Verdict result={result} printed={printed} onPractice={result.practice ? undefined : () => void practice()} />
          {result.practice && original && (
            <Button variant="outline" className="mt-3 w-full" onClick={() => setResult(original)}>Back to the real record</Button>
          )}
        </section>
      )}

      <Card icon={<GitCompare className="size-5" />} title="Compare two copies" sub="E.g. the worker's copy and the one given to the maistry last month. Shows which days differ and where the seals split.">
        <label className="grid gap-1 text-sm font-semibold">Copy A<input className={fileInput} type="file" accept="application/json,.json" onChange={(e) => void pick('a', e.target.files?.[0])} /></label>
        <label className="grid gap-1 text-sm font-semibold">Copy B<input className={fileInput} type="file" accept="application/json,.json" onChange={(e) => void pick('b', e.target.files?.[0])} /></label>
        {comparison && <CompareView c={comparison} />}
      </Card>

      <BottomNav always />
    </main>
  );
}
