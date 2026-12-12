'use client';

// What the connectors produced after a yes. Links open the app with everything
// written; the user presses send. The only things sent without a further tap are
// rows: to the user's own Google Sheet, and to a custom connector the team owner
// added for that skill. Both were connected for exactly that.

import { ArrowRight, Check, LoaderCircle, Webhook } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import type { Effect } from '@/lib/flow/actions';
import { ConnectorLogo } from './connector-logo';

export function Effects({ effects }: { effects: Effect[] }) {
  const links = effects.filter((e) => e.type === 'share' || e.type === 'handoff' || e.type === 'fill');
  const qr = effects.find((e): e is Extract<Effect, { type: 'qr' }> => e.type === 'qr');
  const posts = effects.filter((e): e is Extract<Effect, { type: 'post' }> => e.type === 'post');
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
      {(qr || posts.length > 0) && (
        <div className="flex flex-wrap items-start gap-3">
          {qr && <UpiQr text={qr.text} label={qr.label} />}
          {posts.length > 0 && (
            <div className="grid gap-2">
              {posts.map((p) => <PostedRow key={p.url} url={p.url} row={p.row} name={p.app === 'webhook' ? p.name ?? 'Team connector' : null} />)}
            </div>
          )}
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

// Rows already posted, by row and URL: the saved turn stays in memory, so coming
// back to Speak remounts its card, and that must not send the same row twice. One
// row can go to several places (a sheet and a team webhook), so the URL is part of the key.
const POSTED = new WeakMap<object, Map<string, Promise<boolean>>>();

function PostedRow({ url, row, name }: { url: string; row: object; name: string | null }) {
  const [status, setStatus] = useState<'sending' | 'sent' | 'failed'>('sending');
  useEffect(() => {
    let live = true;
    const byUrl = POSTED.get(row) ?? new Map<string, Promise<boolean>>();
    POSTED.set(row, byUrl);
    let p = byUrl.get(url);
    if (!p) {
      p = fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(row) })
        .then(() => true, () => false);
      byUrl.set(url, p);
    }
    p.then((ok) => { if (live) setStatus(ok ? 'sent' : 'failed'); });
    return () => { live = false; };
  }, [url, row]);
  const where = name ?? 'your Google Sheet';
  return (
    <span className="inline-flex h-10 items-center gap-2 rounded-xl border-2 border-foreground bg-card pr-3 pl-1.5 text-sm font-semibold" role="status">
      {name ? (
        <span className="grid size-6 place-items-center rounded-md border-2 border-foreground bg-lavender" aria-hidden><Webhook className="size-3.5" /></span>
      ) : (
        <ConnectorLogo id="google-sheets" size="sm" />
      )}
      {status === 'sending' ? `Sending to ${where}…` : status === 'sent' ? <>Sent to {where} <Check className="size-4" aria-hidden /></> : `Could not reach ${where}; it is still saved here`}
    </span>
  );
}
