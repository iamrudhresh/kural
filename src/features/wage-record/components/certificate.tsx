'use client';

// A draft of the certificate in the Schedule to the Bharatiya Sakshya
// Adhiniyam 2023 [section 63(4)(c)], with the hash report it asks to have
// enclosed. We fill in only what the app can know: the hashes and the
// algorithm. Names, device details, ticks and signatures are for people.

import { ArrowLeft, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PublicKeyJwk, Sealed } from '@kural/evidence';

const blank = '______________________';

function Part({ letter, by, signature, head, count }: { letter: 'A' | 'B'; by: string; signature: string; head: string; count: number }) {
  return (
    <section className="space-y-2 break-inside-avoid">
      <h2 className="text-center font-bold">PART {letter}<br /><span className="font-normal">(To be filled by the {by})</span></h2>
      <p>I, {blank} (Name), Son/daughter/spouse of {blank} residing/employed at {blank} do hereby solemnly affirm and sincerely state and submit as follows:—</p>
      <p>{letter === 'A'
        ? 'I have produced electronic record/output of the digital record taken from the following device/digital record source (tick mark):—'
        : 'The produced electronic record/output of the digital record are obtained from the following device/digital record source (tick mark):—'}</p>
      <p>☐ Computer / Storage Media ☐ DVR ☐ Mobile ☐ Flash Drive ☐ CD/DVD ☐ Server ☐ Cloud ☐ Other: {blank}</p>
      <p>Make &amp; Model: {blank} Color: {blank}<br />Serial Number: {blank}<br />IMEI/UIN/UID/MAC/Cloud ID {blank} (as applicable)<br />and any other relevant information, if any, about the device/digital record {blank} (specify).</p>
      {letter === 'A' && (
        <>
          <p>The digital device or the digital record source was under the lawful control for regularly creating, storing or processing information for the purposes of carrying out regular activities and during this period, the computer or the communication device was working properly and the relevant information was regularly fed into the computer during the ordinary course of business. If the computer/digital device at any point of time was not working properly or out of operation, then it has not affected the electronic/digital record or its accuracy. The digital device or the source of the digital record is:—</p>
          <p>☐ Owned ☐ Maintained ☐ Managed ☐ Operated by me (select as applicable).</p>
        </>
      )}
      <p className="break-all">I state that the HASH value/s of the electronic/digital record/s is <b>{head}</b> (last of {count} chained records; all are listed in the enclosed hash report), obtained through the following algorithm:—<br />☐ SHA1 ☒ SHA256 ☐ MD5 ☐ Other {blank}<br />(Hash report to be enclosed with the certificate)</p>
      <p className="pt-6 text-right">({signature})</p>
      <p>Date (DD/MM/YYYY): {blank}<br />Time (IST): {blank} hours (In 24 hours format)<br />Place: {blank}</p>
    </section>
  );
}

export function Certificate({ chain, keys, workerName, onBack }: {
  chain: readonly Sealed[];
  keys: Record<string, PublicKeyJwk>;
  workerName?: string;
  onBack: () => void;
}) {
  const head = chain.at(-1)?.hash;
  return (
    <main id="viewCertificate" className="mx-auto w-full max-w-3xl space-y-4 p-4 text-sm print:max-w-none print:p-0">
      <div className="grid grid-cols-2 gap-3 print:hidden">
        <Button variant="outline" onClick={onBack}><ArrowLeft aria-hidden />Back</Button>
        <Button onClick={() => window.print()}><Printer aria-hidden />Print</Button>
      </div>
      <p className="rounded-xl border border-destructive p-3 font-semibold">
        DRAFT. This is not a certificate until the people named in it fill it in and sign it. No court has
        tested a record from this app. Take legal advice before relying on it.
      </p>
      {!head ? (
        <p>Nothing on this phone is sealed, so there is no hash value to certify.</p>
      ) : (
        <>
          <h1 className="text-center text-lg font-bold">THE SCHEDULE<br /><span className="text-sm font-normal">[See section 63(4)(c)]</span><br />CERTIFICATE</h1>
          <Part letter="A" by="Party" signature="Name and signature" head={head} count={chain.length} />
          <Part letter="B" by="Expert" signature="Name, designation and signature" head={head} count={chain.length} />
          <section className="space-y-2">
            <h2 className="font-bold">Hash report (SHA-256)</h2>
            <p>Record of wages kept by: {workerName || blank}. Signing key ID/s: {Object.keys(keys).join(', ')}</p>
            <table className="w-full table-fixed border-collapse text-xs">
              <thead><tr><th className="w-10 border p-1">#</th><th className="w-20 border p-1">Type</th><th className="border p-1">Record hash</th><th className="border p-1">Recording hash</th></tr></thead>
              <tbody>
                {chain.map((r) => (
                  <tr key={r.seq} className="break-inside-avoid">
                    <td className="border p-1">{r.seq}</td>
                    <td className="border p-1">{r.type}</td>
                    <td className="border p-1 font-mono break-all">{r.hash}</td>
                    <td className="border p-1 font-mono break-all">{r.audioSha256 ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </main>
  );
}
