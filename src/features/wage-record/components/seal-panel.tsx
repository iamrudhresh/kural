import { BadgeCheck, Clock, Loader2, Phone, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { maskPhone } from '@kural/evidence';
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
}: {
  state: SealState;
  anchor: Anchor | null;
  keys: Record<string, PublicKeyJwk>;
  chainLength: number;
  onVerify: () => void;
  onAnchor?: () => void;
  anchoring?: boolean;
  /** The maistry binding, when he has proved he holds a number. */
  maistry?: { phone: string; verifiedAt: string; serverKeyId: string; verified: boolean } | null;
}) {
  const verdict = state.kind === 'checked' ? state.verdict : null;
  const tone = !verdict ? 'unknown' : verdict.ok ? 'intact' : 'broken';
  const keyIds = Object.keys(keys);

  const Icon =
    state.kind === 'checking'
      ? Loader2
      : !verdict
        ? ShieldQuestion
        : verdict.ok
          ? ShieldCheck
          : ShieldAlert;

  const headline =
    state.kind === 'unsealed'
      ? 'சீல் இல்லை / Not sealed'
      : state.kind === 'checking'
        ? 'சரிபார்க்கிறது / Checking…'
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
          {headline}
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
            {verdict?.ok ? (
              <>
                All {chainLength} records were signed on the worker&apos;s own phone, and each one still
                matches what was signed. Nothing has been altered since it was recorded.
              </>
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

      {maistry && (
        <div className="space-y-1 border-t border-current/15 pt-3 text-sm text-foreground">
          <h3 className="flex items-center gap-2 font-semibold">
            <Phone aria-hidden className="size-4" />
            மேஸ்திரி நம்பர் / Maistry&apos;s number
          </h3>
          <p>
            The holder of <b>{maskPhone(maistry.phone)}</b> entered a code we sent, on{' '}
            {new Date(maistry.verifiedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST,
            against these exact terms.
          </p>
          {/* The honest part. Everything else on this page rests on a key only the
              worker's phone holds; this one rests on ours, and a reader deserves
              to know which is which rather than seeing one uniform green tick. */}
          <p className="text-muted-foreground">
            This line is <b>weaker than the rest of this page</b>. It is signed by Kural Saatchi’s
            own server key ({maistry.serverKeyId}), not by the worker’s phone — so it shows the
            worker did not invent it, but we could have. It proves someone held that number, not
            who they are.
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
