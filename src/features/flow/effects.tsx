'use client';

// What the connectors produced after a yes. Links open the app with everything
// written; the user presses send. The one thing sent without a further tap is the
// row for the user's own Google Sheet, which they connected for exactly that.

import { ArrowRight, Check, LoaderCircle } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import type { Effect } from '@/lib/flow/actions';
import { ConnectorLogo } from './connector-logo';

export function Effects({ effects }: { effects: Effect[] }) {
  const links = effects.filter((e) => e.type === 'share' || e.type === 'handoff' || e.type === 'fill');
  const qr = effects.find((e): e is Extract<Effect, { type: 'qr' }> => e.type === 'qr');
  const post = effects.find((e): e is Extract<Effect, { type: 'post' }> => e.type === 'post');
  return (
    <div className="mt-4 grid gap-3">
      {links.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {links.map((e) =>
            e.type === 'share' ? (
              <a key={e.url} href={e.url} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl border-2 border-foreground bg-card pr-3 pl-1.5 text-sm font-semibold hover:bg-lavender">
                <ConnectorLogo id={e.app ?? 'whatsapp-share'} size="sm" /> {e.label} <ArrowRight className="size-4" aria-hidden />
              </a>
            ) : e.type === 'handoff' ? (
              <a key={e.url} href={e.url} className="inline-flex h-10 items-center gap-1.5 rounded-xl border-2 border-foreground bg-foreground px-3 text-sm font-semibold text-background">
                Open Kural Saatchi to read back and seal <ArrowRight className="size-4" aria-hidden />
              </a>
            ) : (
              <span key="fill" className="inline-flex h-10 items-center rounded-xl border-2 border-foreground bg-card px-3 text-sm font-semibold">Form fields ready to fill</span>
            ),
          )}
        </div>
      )}
      {(qr || post) && (
        <div className="flex flex-wrap items-start gap-3">
          {qr && <UpiQr text={qr.text} label={qr.label} />}
          {post && <SheetRow url={post.url} row={post.row} />}
        </div>
      )}
    </div>
  );
}

function UpiQr({ text, label }: { text: string; label: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(text, { margin: 1, width: 200, errorCorrectionLevel: 'M' }).then((u) => { if (live) setSrc(u); });
    return () => { live = false; };
  }, [text]);
  return (
    <figure className="grid justify-items-center gap-1 rounded-2xl border-2 border-foreground bg-white p-3">
      {src ? <img src={src} alt={`UPI QR: ${label}`} width={160} height={160} /> : <span className="grid size-40 place-items-center"><LoaderCircle className="animate-spin" aria-hidden /></span>}
      <figcaption className="flex items-center gap-1.5 text-sm font-semibold"><ConnectorLogo id="upi" size="sm" />{label}</figcaption>
      <span className="text-xs text-muted-foreground">Google Pay · PhonePe · Paytm · BHIM</span>
    </figure>
  );
}

// Rows already posted, by identity: the saved turn stays in memory, so coming back
// to Speak remounts its card, and that must not add the same row twice.
const POSTED = new WeakMap<object, Promise<boolean>>();

function SheetRow({ url, row }: { url: string; row: object }) {
  const [status, setStatus] = useState<'sending' | 'sent' | 'failed'>('sending');
  useEffect(() => {
    let live = true;
    let p = POSTED.get(row);
    if (!p) {
      p = fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(row) })
        .then(() => true, () => false);
      POSTED.set(row, p);
    }
    p.then((ok) => { if (live) setStatus(ok ? 'sent' : 'failed'); });
    return () => { live = false; };
  }, [url, row]);
  return (
    <span className="inline-flex h-10 items-center gap-2 rounded-xl border-2 border-foreground bg-card pr-3 pl-1.5 text-sm font-semibold" role="status">
      <ConnectorLogo id="google-sheets" size="sm" />
      {status === 'sending' ? 'Adding a row to your sheet…' : status === 'sent' ? <>Row sent to your Google Sheet <Check className="size-4" aria-hidden /></> : 'Could not reach your sheet; it is still saved here'}
    </span>
  );
}
