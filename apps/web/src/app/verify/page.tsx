'use client';

import { BottomNav } from '@/features/flow/app-nav';

// Check a saved copy of a record on any device. The file is read here in the
// browser and is not uploaded.

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { entryProblems, statementRows, totals } from '@kural/core';
import { checkBundle, fromBase64, holdsSeal, parsePrintedSeal, readBundle, type Bundle, type BundleCheck, type PrintedSeal } from '@/lib/bundle';

export default function VerifyPage() {
  const [result, setResult] = useState<{ bundle: Bundle; check: BundleCheck } | null>(null);
  const [error, setError] = useState('');
  // Set when this page was opened from the code on a printed statement.
  const [printed, setPrinted] = useState<PrintedSeal | null>(null);
  useEffect(() => setPrinted(parsePrintedSeal(window.location.hash)), []);

  const open = async (file?: File) => {
    setResult(null);
    setError('');
    if (!file) return;
    try {
      const bundle = readBundle(await file.text());
      setResult({ bundle, check: await checkBundle(bundle) });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const play = (id: string) => {
    const clip = result!.bundle.clips[id];
    void new Audio(URL.createObjectURL(new Blob([fromBase64(clip.base64)], { type: clip.type }))).play();
  };

  const check = result?.check;
  const intact = check?.chain?.ok && !check.rateMismatches.length && check.entries.ok;

  return (
    <main className="mx-auto w-full max-w-2xl space-y-4 p-4">
      <h1 className="font-serif text-3xl">Check a saved record</h1>
      <p className="text-sm text-muted-foreground">Choose the file saved with “Save a copy”. It stays on this device.</p>
      <input id="bundleFile" className="block w-full max-w-full text-sm" type="file" accept="application/json,.json" onChange={(e) => void open(e.target.files?.[0])} />
      {printed && !result && <p className="text-sm font-semibold">Statement seal #{printed.seq} read. Now choose the saved copy.</p>}
      {printed && result && (
        <p className={`font-bold ${holdsSeal(result.bundle, printed) ? 'text-forest' : 'text-destructive'}`}>
          {holdsSeal(result.bundle, printed)
            ? `This copy holds seal #${printed.seq} from the printed statement.`
            : `This copy does NOT hold seal #${printed.seq} from the printed statement.`}
        </p>
      )}
      {error && <p className="text-destructive">{error}</p>}
      {result && check && (
        <>
          <p className={`rounded-2xl border p-3 text-lg font-bold ${intact ? 'border-forest text-forest' : 'border-destructive text-destructive'}`}>
            {!check.chain ? 'Not sealed: nothing here can be checked'
              : check.rateMismatches.length ? `DAILY RATE CHANGED for ${check.rateMismatches.join(', ')}`
              : !check.chain.ok ? 'SEAL BROKEN' : check.entries.ok ? 'Seal intact' : 'ENTRIES DO NOT MATCH THE SEAL'}
          </p>
          <ul className="text-sm">
            <li>{check.chain?.records.length ?? 0} sealed records, {check.recordings} recordings</li>
            {check.chain?.records.map((r, i) => r.problems.length > 0 && <li key={i} className="text-destructive">Record #{i}: {r.problems.join('; ')}</li>)}
            {entryProblems(check.entries).map((line) => <li key={line} className={check.entries.ok ? 'font-semibold' : 'text-destructive'}>{line}</li>)}
            {check.countersignatures.map((s) => (
              <li key={s.seq} className={s.valid && s.verdict === 'agree' ? '' : 'text-destructive'}>
                {s.maistry}: {s.role} {s.verdict === 'agree' ? 'agreed' : 'refused'} on a second phone, key {s.keyId}
                {s.valid ? '' : ' — does not cover these terms'}
              </li>
            ))}
            <li className="break-all">Signing key ID/s: {Object.keys(result.bundle.data.keys ?? {}).join(', ') || 'none'}</li>
          </ul>
          <p className="text-sm text-muted-foreground">
            This shows the file agrees with its own keys. Compare the key ID and seal numbers with a statement
            printed earlier to rule out a copy rebuilt under another key.
          </p>
          {result.bundle.data.jobs.map((job) => (
            <section key={job.id} className="space-y-1 text-sm">
              <h2 className="font-bold">{job.maistry || '?'} · ₹{job.rate} a day · due ₹{totals(job, result.bundle.data.entries).due}</h2>
              {statementRows(job, result.bundle.data.entries).map((row) => (
                <p key={row.id} className="flex items-center gap-2">
                  {new Date(row.date).toLocaleDateString('en-IN')} · day {row.day ?? '—'} · advance ₹{row.advance}
                  {result.bundle.clips[row.id] && <Button size="sm" variant="secondary" onClick={() => play(row.id)}>Play</Button>}
                </p>
              ))}
            </section>
          ))}
        </>
      )}
    <BottomNav always />
    </main>
  );
}
