import { BadgeCheck, Clock, IndianRupee, Loader2, Phone, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { maskPhone } from '@kural/evidence';
import { entryProblems } from '@kural/core';
import type { EntryCheck, TermsCheck } from '@kural/core';
import type { Anchor, ChainVerdict } from '@kural/evidence';
import type { PublicKeyJwk } from '@kural/evidence';

// Like the rest of the statement, this is for the maistry and the labour
// officer, so it is Tamil and English whatever language the worker speaks.

export type SealState =
  | { kind: 'unsealed' }
  | { kind: 'checking' }
  | { kind: 'checked'; verdict: ChainVerdict };

const TONE = {
  intact: 'border-forest/40 bg-forest/8 text-forest',
  broken: 'border-destructive/50 bg-destructive/8 text-destructive',
  unknown: 'border-border bg-muted text-muted-foreground',
} as const;

const rupees = (v: number) => `₹${v.toLocaleString('en-IN')}`;

/** Short enough to read aloud, long enough not to collide. */
const short = (hash: string) => `${hash.slice(0, 12)}…`;

/** Rendered twice — collapsed on screen, open on paper — so the wording cannot drift apart.
 *  The caveat travels with the command on purpose: a printed statement that drops it would
 *  claim the timestamp is verified when all we have done is store it. */
const VERIFY_HELP = (
  <>
    <p className="mt-2">
      We have <b>not</b> verified the authority&apos;s signature — that needs its certificate
      chain. The token is stored exactly as received so that anyone can:
    </p>
    <pre className="mt-1 overflow-x-auto rounded-lg bg-foreground/5 p-2 font-mono text-xs print:whitespace-pre-wrap print:break-all">
      openssl ts -verify -in anchor.tsr -data head.txt -CAfile ca-bundle.crt
    </pre>
  </>
);

export function SealPanel({
  state,
  anchor,
  keys,
  chainLength,
  onVerify,
  onAnchor,
  anchoring,
  maistry,
  terms,
  entries,
}: {
  state: SealState;
  anchor: Anchor | null;
  keys: Record<string, PublicKeyJwk>;
  chainLength: number;
  onVerify: () => void;
  onAnchor?: () => void;
  anchoring?: boolean;
  /** The maistry binding, when he has proved he holds a number. */
  maistry?: { phone: string; verifiedAt: string; serverKeyId: string; verified: boolean; delivery?: 'sms' | 'screen' } | null;
  /** The live job's terms against the sealed ones. */
  terms?: TermsCheck | null;
  /** The live entries against their sealed records. */
  entries?: EntryCheck | null;
}) {
  const verdict = state.kind === 'checked' ? state.verdict : null;

  // A chain can verify perfectly while the daily rate has been rewritten
  // underneath it: the chain covers the records, and the rate lives on the job.
  // So the terms check gets equal standing with the chain verdict here. Showing
  // "Seal intact" above a rewritten rate is the exact failure this guards.
  const rewritten = terms?.status === 'mismatch';
  // Likewise for the days and advances: the chain can verify while the rows
  // the totals are added from say something else.
  const edited = entries && !entries.ok ? entryProblems(entries) : [];
  // Removed with no note is a question for a person, not proof of tampering.
  const unnoted = entries?.ok && entries.removed.length ? entryProblems(entries) : [];
  const tone = rewritten || edited.length ? 'broken' : !verdict || (verdict.ok && unnoted.length) ? 'unknown' : verdict.ok ? 'intact' : 'broken';
  const keyIds = Object.keys(keys);

  const Icon =
    state.kind === 'checking'
      ? Loader2
      : rewritten || edited.length
        ? ShieldAlert
        : !verdict
          ? ShieldQuestion
          : verdict.ok
            ? ShieldCheck
            : ShieldAlert;

  const headline =
    state.kind === 'checking'
      ? 'சரிபார்க்கிறது / Checking…'
      : rewritten
        ? 'சம்பளம் மாற்றப்பட்டது / DAILY RATE CHANGED'
        : state.kind === 'unsealed'
          ? 'சீல் இல்லை / Not sealed'
          : verdict!.ok
            ? 'சீல் சரி / Seal intact'
            : 'சீல் உடைந்தது / SEAL BROKEN';

  return (
    <section
      aria-labelledby="sealHeading"
      className={cn('space-y-3 rounded-2xl border p-4 print:break-inside-avoid', TONE[tone])}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sealHeading" className="flex items-center gap-2 font-serif text-xl">
          <Icon aria-hidden className={cn('size-5', state.kind === 'checking' && 'animate-spin')} />
          {edited.length && !rewritten ? 'பதிவு சீலுடன் பொருந்தவில்லை / Entries do not match the seal'
            : unnoted.length && !rewritten && verdict?.ok ? 'சீல் சரி, நீக்கியதை பார்க்கவும் / Seal intact, but check removed entries' : headline}
        </h2>
        <Button
          size="sm"
          variant="outline"
          className="print:hidden"
          onClick={onVerify}
          disabled={state.kind === 'checking' || state.kind === 'unsealed'}
        >
          மீண்டும் சரிபார் / Re-check
        </Button>
      </div>

      {unnoted.length > 0 && <p className="text-sm font-semibold">{unnoted.join('. ')}.</p>}
      {edited.length > 0 && (
        <ul className="text-sm font-semibold text-destructive">
          {edited.map((line) => <li key={line}>{line}</li>)}
        </ul>
      )}

      {state.kind === 'unsealed' ? (
        <p className="text-sm">
          கணக்கு சரி, ஆனால் சீல் இல்லை.
          <span className="mt-1 block">
            These entries are recorded but not sealed — either this phone could not hold a signing
            key, or they were written down before sealing was switched on. The wages below are still
            the worker&apos;s own record; they simply carry no cryptographic proof of not having been
            altered since.
          </span>
        </p>
      ) : (
        <>
          <p className="text-sm">
            {edited.length ? (
              'The records in the chain are the signed ones. The rows below no longer say what they say, so do not rely on the totals.'
            ) : verdict?.ok ? (
              // "Nothing has been altered" is only true of what the chain covers.
              // With the rate rewritten underneath it, that sentence on its own
              // would contradict the headline directly above it — the precise
              // overclaim this panel exists to avoid.
              rewritten ? (
                <>
                  All {chainLength} records in the chain were signed on the worker&apos;s own phone and
                  still match what was signed, so the <b>days</b> below are unaltered. The rate they are
                  priced at is not part of that chain, and it <b>has</b> been changed — see below.
                </>
              ) : (
                <>
                  All {chainLength} records were signed on the worker&apos;s own phone, and each one still
                  matches what was signed. Nothing has been altered since it was recorded.
                </>
              )
            ) : verdict ? (
              <>
                {verdict.records.filter((r) => !r.ok).length} of {chainLength} records no longer match
                what was signed. The first is <b>#{verdict.firstBreak}</b>. Rows below are marked
                individually — the rest of the statement is unaffected.
              </>
            ) : (
              <>Checking {chainLength} signed records…</>
            )}
          </p>

          {verdict && !verdict.ok && (
            <ul className="space-y-1 text-sm">
              {verdict.records
                .filter((r) => !r.ok)
                .map((r) => (
                  <li key={r.seq}>
                    <b>#{r.seq}</b> — {r.problems.join('; ')}
                  </li>
                ))}
            </ul>
          )}
        </>
      )}

      {/* The time anchor: the one claim that does not rest on this phone. */}
      <div className="space-y-2 border-t border-current/15 pt-3 text-sm text-foreground">
        <h3 className="flex items-center gap-2 font-semibold">
          <Clock aria-hidden className="size-4" />
          நேரம் / Independent date
        </h3>
        {anchor ? (
          <>
            <p>
              A timestamping authority saw this record on{' '}
              <b>{new Date(anchor.genTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</b>{' '}
              and said so in a token signed with its own certificate, not ours.
            </p>
            <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
              <dt className="text-muted-foreground">Authority</dt>
              <dd className="break-all">{anchor.tsa}</dd>
              <dt className="text-muted-foreground">Serial</dt>
              <dd className="break-all tabular-nums">{anchor.serialNumber}</dd>
              <dt className="text-muted-foreground">Covers records</dt>
              <dd>0 – {anchor.seq}</dd>
              <dt className="text-muted-foreground">Digest stamped</dt>
              <dd className="break-all font-mono text-xs">{anchor.hash}</dd>
            </dl>
            <p className="text-muted-foreground">
              Because each record&apos;s digest includes the one before it, this single token shows every
              record up to #{anchor.seq} already existed at that time.
            </p>
            {/* A closed <details> prints as nothing, and there is no Tailwind utility that opens
                one (`open` is a variant, not a property). Printing this collapsed would drop both
                the caveat and the command, leaving the paper claiming MORE than the screen does.
                So: collapsible on screen, always open on paper, with the text written once. */}
            <details className="print:hidden">
              <summary className="cursor-pointer">How to check this yourself</summary>
              {VERIFY_HELP}
            </details>
            <div className="hidden print:block">
              <p className="font-semibold">How to check this yourself</p>
              {VERIFY_HELP}
            </div>
          </>
        ) : (
          <>
            <p>
              Not yet dated by anyone outside this phone. Every time shown above comes from the
              phone&apos;s own clock.
            </p>
            {onAnchor && (
              <Button size="sm" variant="outline" className="print:hidden" onClick={onAnchor} disabled={anchoring}>
                {anchoring ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Clock aria-hidden />}
                {anchoring ? 'Asking…' : 'Get an independent timestamp'}
              </Button>
            )}
          </>
        )}
      </div>

      {terms && terms.status !== 'unsealed' && (
        <div className="space-y-1 border-t border-current/15 pt-3 text-sm text-foreground">
          <h3 className="flex items-center gap-2 font-semibold">
            <IndianRupee aria-hidden className="size-4" />
            ஒப்புக்கொண்ட சம்பளம் / The agreed rate
          </h3>
          {terms.status === 'match' ? (
            <p>
              The rate this statement is priced at — <b>{rupees(terms.sealed.rate)} a day</b> — is the
              rate sealed onto the chain on{' '}
              {new Date(terms.at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}, before
              any of the days below were recorded. Every total on this page is that rate times the
              days worked, so sealing it is what stops the totals being rewritten.
            </p>
          ) : (
            <>
              <p className="font-semibold text-destructive">
                இந்த சம்பளம் சீல் செய்ததோட பொருந்தல.
                <span className="mt-1 block">
                  The rate on this statement does <b>not</b> match the rate that was sealed.
                </span>
              </p>
              <table className="mt-2 w-full max-w-sm text-left">
                <tbody>
                  <tr>
                    <th scope="row" className="pr-3 font-normal">Sealed {new Date(terms.at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}</th>
                    <td className="font-mono font-semibold">{rupees(terms.sealed.rate)}/day</td>
                  </tr>
                  <tr>
                    <th scope="row" className="pr-3 font-normal">On this statement now</th>
                    <td className="font-mono font-semibold text-destructive">{rupees(terms.live.rate)}/day</td>
                  </tr>
                </tbody>
              </table>
              {terms.fields.filter((f) => f !== 'rate').length > 0 && (
                <p className="mt-1">
                  Also changed since sealing: {terms.fields.filter((f) => f !== 'rate').join(', ')}.
                </p>
              )}
              <p className="mt-2 text-muted-foreground">
                The chain of daily entries may still verify — it covers the days, not the price they
                were agreed at. This line is the price. <b>Treat every total on this page as
                unreliable until the two agree.</b>
              </p>
            </>
          )}
        </div>
      )}

      {terms?.status === 'unsealed' && (
        <div className="space-y-1 border-t border-current/15 pt-3 text-sm text-foreground">
          <h3 className="flex items-center gap-2 font-semibold">
            <IndianRupee aria-hidden className="size-4" />
            ஒப்புக்கொண்ட சம்பளம் / The agreed rate
          </h3>
          {/* Stated plainly rather than hidden: we genuinely cannot tell an old
              record from a removed one, and implying otherwise would be the same
              overclaim this whole panel exists to avoid. */}
          <p className="text-muted-foreground">
            No sealed rate is on record for this job, so the daily rate below cannot be checked
            against anything. The job was either recorded before rates were sealed, or saved on a
            phone that could not hold a signing key. The entries may still be sealed; the price they
            are multiplied by is not.
          </p>
        </div>
      )}

      {maistry && (
        <div className="space-y-1 border-t border-current/15 pt-3 text-sm text-foreground">
          <h3 className="flex items-center gap-2 font-semibold">
            <Phone aria-hidden className="size-4" />
            மேஸ்திரி நம்பர் / Maistry&apos;s number
          </h3>
          <p>
            {maistry.delivery === 'sms'
              ? <>The holder of <b>{maskPhone(maistry.phone)}</b> entered a code we sent by SMS, on{' '}</>
              : <>A code for <b>{maskPhone(maistry.phone)}</b> was shown on this screen, <b>not sent</b>, and entered on{' '}</>}
            {new Date(maistry.verifiedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST,
            against these exact terms.
          </p>
          {/* The honest part. Everything else on this page rests on a key only the
              worker's phone holds; this one rests on ours, and a reader deserves
              to know which is which rather than seeing one uniform green tick. */}
          <p className="text-muted-foreground">
            This line is <b>weaker than the rest of this page</b>. It is signed by Kural Saatchi’s
            own server key ({maistry.serverKeyId}), not by the worker’s phone — so it shows the
            worker did not invent it, but we could have. {maistry.delivery === 'sms' ? 'It proves someone held that number, not who they are.' : 'Without an SMS it does not even show that anyone held the number.'}
            {' '}
            {maistry.verified
              ? 'The signature checks out against the key stored with the record.'
              : 'The signature does NOT check out — treat this binding as unproven.'}
          </p>
        </div>
      )}

      {keyIds.length > 0 && (
        <div className="space-y-1 border-t border-current/15 pt-3 text-sm text-foreground">
          <h3 className="flex items-center gap-2 font-semibold">
            <BadgeCheck aria-hidden className="size-4" />
            கையொப்பம் / Signing key{keyIds.length > 1 ? 's' : ''}
          </h3>
          <p className="text-muted-foreground">
            Generated on the worker&apos;s phone and never sent anywhere. The private half cannot be
            exported, by them or by us, so no one else can produce these signatures.
          </p>
          <ul className="font-mono text-xs">
            {keyIds.map((id) => (
              <li key={id} className="break-all">
                {id} · {keys[id].x}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export { short as shortHash };
