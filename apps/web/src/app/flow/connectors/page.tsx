'use client';

import { Dialog } from '@base-ui/react/dialog';
import { Check, Clock, Copy, ExternalLink, FileText, MessageCircle, Phone, Plug, QrCode, ShieldCheck, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { CONNECTORS, SHEETS_SCRIPT, libraryMetas, validSheetUrl, validVpa } from '@kural/skills';
import type { ConnectorMeta } from '@kural/skills';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConnectorLogo } from '@/features/flow/connector-logo';
import { usePlatform } from '@/features/flow/use-platform';
import { cn } from '@/lib/utils';

const WAGE = [
  { name: 'WhatsApp', icon: MessageCircle, href: '/', what: 'Sends the amount due, the days, and the UPI link to the maistry, the family or a union contact. You pick the chat.' },
  { name: 'UPI: pay my dues', icon: QrCode, href: '/', what: 'A QR for the exact amount due, paid to the worker\'s own UPI ID. The maistry approves in GPay, PhonePe, Paytm or BHIM.' },
  { name: 'Wage slip and statement (PDF)', icon: FileText, href: '/', what: 'Prints the day-by-day statement with its hashes: the slip the Code on Wages (s.50) says the worker should get.' },
  { name: 'Maistry phone check (OTP)', icon: Phone, href: '/', what: 'Binds the maistry\'s phone number to the job with a one-time code. It binds a number, not a person.' },
  { name: 'Public time-stamp (RFC 3161)', icon: Clock, href: '/about', what: 'A time-stamp authority dates the seal, so nobody can claim the record was written later.' },
  { name: 'Verify', icon: ShieldCheck, href: '/verify', what: 'Anyone, such as a labour officer, opens the record file and sees which day, if any, was changed.' },
];

/** Which skills can send to a connector: read from skill headers only. */
function usedBy(id: string): string[] {
  return libraryMetas().filter((m) => m.connectors.includes(id)).map((m) => m.name);
}

export default function ConnectorsPage() {
  const [state] = usePlatform();
  // Google and the form filler are not wired to a real account yet: shown as coming soon, never connectable.
  const SOON = new Set(['google-sheets', 'google-calendar', 'gmail', 'fill-form']);
  const soon = CONNECTORS.filter((c) => SOON.has(c.id));
  const apps = CONNECTORS.filter((c) => c.kind === 'app' && !SOON.has(c.id));
  const builtIn = CONNECTORS.filter((c) => c.kind === 'built-in' && !SOON.has(c.id));
  const connected = apps.filter((c) => state.data.connections[c.id]);
  const available = apps.filter((c) => !state.data.connections[c.id]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <section>
        <h1 className="font-serif text-4xl">Connectors</h1>
        <p className="mt-1 max-w-2xl text-muted-foreground">
          Where a sealed wage record goes. Every one marked here works today, and none sends or pays by itself: you press send,
          the maistry approves the payment in his own app.
        </p>
      </section>

      <Grid title="For the worker's wage" note="On the Today screen and the statement. Always on.">
        {WAGE.map((w) => (
          <Link key={w.name} href={w.href} className="flex gap-3 rounded-2xl border-2 border-foreground bg-card p-4 hover:bg-lavender">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-lavender"><w.icon className="size-5" aria-hidden /></span>
            <span className="min-w-0">
              <span className="block font-heading font-bold">{w.name}</span>
              <span className="block text-sm text-muted-foreground">{w.what}</span>
            </span>
          </Link>
        ))}
      </Grid>

      {connected.length > 0 && (
        <Grid title="Optional add-ons: connected" note={`${connected.length} app${connected.length === 1 ? '' : 's'} your skills can send to.`}>
          {connected.map((c) => <AppCard key={c.id} c={c} />)}
        </Grid>
      )}
      {available.length > 0 && (
        <Grid title="Optional add-ons for a shop" note="For the employer who also keeps a shop. Free to connect, and can be disconnected at any time.">
          {available.map((c) => <AppCard key={c.id} c={c} />)}
        </Grid>
      )}
      <Grid title="Coming soon" note="Planned, not connected to a real account yet.">
        {soon.map((c) => (
          <article key={c.id} className="flex gap-3 rounded-2xl border-2 border-dashed border-foreground/40 bg-card/60 p-4 opacity-80">
            <ConnectorLogo id={c.id} />
            <div className="min-w-0">
              <h3 className="font-heading font-bold">{c.name}</h3>
              <p className="text-xs text-muted-foreground">by {c.by} · coming soon</p>
              <p className="mt-1 text-sm text-muted-foreground">{c.description}</p>
            </div>
          </article>
        ))}
      </Grid>
      <Grid title="Built in" note="Always on. These keep everything on this phone.">
        {builtIn.map((c) => (
          <article key={c.id} className="flex gap-3 rounded-2xl border-2 border-dashed border-foreground/40 bg-card/60 p-4">
            <ConnectorLogo id={c.id} />
            <div className="min-w-0">
              <h3 className="font-heading font-bold">{c.name}</h3>
              <p className="text-xs text-muted-foreground">by {c.by} · always on</p>
              <p className="mt-1 text-sm text-muted-foreground">{c.description}</p>
            </div>
          </article>
        ))}
      </Grid>
    </div>
  );
}

function Grid({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <div>
        <h2 className="font-heading text-xl font-bold">{title}</h2>
        <p className="text-sm text-muted-foreground">{note}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}

function AppCard({ c }: { c: ConnectorMeta }) {
  const [state] = usePlatform();
  const conn = state.data.connections[c.id];
  return (
    <article className={cn('flex flex-col gap-3 rounded-2xl border-2 border-foreground bg-card p-4', conn && 'shadow-hard-sm')}>
      <div className="flex items-start gap-3">
        <ConnectorLogo id={c.id} />
        <div className="min-w-0 flex-1">
          <h3 className="font-heading text-lg leading-tight font-bold">{c.name}</h3>
          <p className="text-xs text-muted-foreground">by {c.by}</p>
        </div>
        {conn && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#e3f4ea] px-2 py-0.5 text-xs font-semibold text-[#14532d]">
            <Check className="size-3.5" aria-hidden /> Connected
          </span>
        )}
      </div>
      <p className="flex-1 text-sm text-muted-foreground">{c.description}</p>
      {conn?.vpa && <p className="text-xs"><span className="font-semibold">UPI ID</span> {conn.vpa}</p>}
      {conn?.url && <p className="truncate text-xs"><span className="font-semibold">Sheet</span> {conn.url}</p>}
      <ConnectDialog c={c} />
    </article>
  );
}

function ConnectDialog({ c }: { c: ConnectorMeta }) {
  const [state, platform] = usePlatform();
  const conn = state.data.connections[c.id];
  const [open, setOpen] = useState(false);
  const [vpa, setVpa] = useState(conn?.vpa ?? '');
  const [url, setUrl] = useState(conn?.url ?? '');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [tested, setTested] = useState('');
  const skills = usedBy(c.id);

  const save = () => {
    const r = platform?.connect(c.id, { vpa, url });
    if (r && !r.ok) { setError(r.error ?? 'Could not connect.'); return; }
    setError('');
    setOpen(false);
  };
  const testRow = async () => {
    setTested('Sending…');
    try {
      // The sheet's script answers without CORS headers; a no-cors post still reaches it.
      await fetch(url.trim(), {
        method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ date: new Date().toISOString(), skill: 'Test', customer: '', amount: '', details: 'Flow is connected', heard: '' }),
      });
      setTested('Sent. A row saying "Flow is connected" should appear in your sheet.');
    } catch {
      setTested('Could not reach that URL. Check it is deployed with access for "Anyone".');
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); setError(''); setTested(''); }}>
      <Dialog.Trigger render={<Button variant={conn ? 'outline' : 'default'} className="w-full" />}>
        {conn ? 'Manage' : <><Plug aria-hidden /> Connect</>}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]" />
        <Dialog.Popup className="fixed inset-x-2 top-[6dvh] z-50 mx-auto flex max-h-[88dvh] max-w-lg flex-col overflow-hidden rounded-2xl border-2 border-foreground bg-background shadow-hard outline-none sm:inset-x-6">
          <div className="flex items-start gap-3 border-b-2 border-foreground bg-card p-4">
            <ConnectorLogo id={c.id} size="lg" />
            <div className="min-w-0 flex-1">
              <Dialog.Title className="font-heading text-xl font-bold">{conn ? c.name : `Connect ${c.name}`}</Dialog.Title>
              <p className="text-xs text-muted-foreground">by {c.by}</p>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">{c.description}</Dialog.Description>
            </div>
            <Dialog.Close render={<Button variant="ghost" size="icon" aria-label="Close" />}><X aria-hidden /></Dialog.Close>
          </div>

          <div className="grid gap-4 overflow-y-auto p-4 text-sm">
            <div>
              <h3 className="font-semibold">Flow will be able to</h3>
              <ul className="mt-1 grid gap-1">
                {c.permissions.map((p) => <li key={p} className="flex gap-1.5"><ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />{p}</li>)}
                <li className="flex gap-1.5 text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />Only after you hear the read-back and say yes</li>
              </ul>
            </div>
            {skills.length > 0 && (
              <p><span className="font-semibold">Used by</span> <span className="text-muted-foreground">{skills.join(', ')}</span></p>
            )}

            {c.setup === 'upi' && (
              <label className="grid gap-1 font-semibold">
                Your UPI ID
                <Input value={vpa} onChange={(e) => setVpa(e.target.value.trim())} placeholder="anbustores@okaxis" className="h-10 text-base font-normal"
                  aria-invalid={!!vpa && !validVpa(vpa)} />
                <span className="text-xs font-normal text-muted-foreground">
                  The QR names your shop from Instructions. Customers scan it in Google Pay, PhonePe, Paytm or BHIM and approve the payment themselves.
                </span>
              </label>
            )}

            {c.setup === 'sheet' && (
              <div className="grid gap-2">
                <ol className="grid list-decimal gap-1 pl-5">
                  <li>Open the Google Sheet you want rows in. Choose <strong>Extensions → Apps Script</strong>.</li>
                  <li>Replace the code with this, and save:</li>
                </ol>
                <div className="relative">
                  <pre className="max-h-40 overflow-auto rounded-xl border-2 border-foreground bg-foreground p-3 text-xs text-background"><code>{SHEETS_SCRIPT}</code></pre>
                  <Button size="sm" variant="outline" className="absolute top-2 right-2" onClick={() => {
                    void navigator.clipboard.writeText(SHEETS_SCRIPT).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
                  }}>
                    {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
                <ol start={3} className="grid list-decimal gap-1 pl-5">
                  <li><strong>Deploy → New deployment → Web app</strong>. Execute as: <em>Me</em>. Who has access: <em>Anyone</em>.</li>
                  <li>Copy the web app URL and paste it here.</li>
                </ol>
                <Input value={url} onChange={(e) => setUrl(e.target.value.trim())} placeholder="https://script.google.com/macros/s/…/exec" className="h-10 text-base"
                  aria-invalid={!!url && !validSheetUrl(url)} />
                {validSheetUrl(url) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => void testRow()}>Send a test row</Button>
                    {tested && <span className="text-xs text-muted-foreground" role="status">{tested}</span>}
                  </div>
                )}
                <p className="text-xs text-muted-foreground">Rows go only to your sheet, through your script. Flow cannot read your sheet or your Google account.</p>
              </div>
            )}

            {c.id === 'tally' && (
              <p className="text-muted-foreground">
                After connecting, <strong>Books</strong> shows <em>Export for Tally</em>. In TallyPrime: Gateway of Tally → Import → Vouchers, and pick the file.
                Ledgers named Cash, Sales, Output CGST, Output SGST and Output IGST must exist; a credit sale uses the customer&apos;s name as the party ledger.
              </p>
            )}
            {c.id === 'google-calendar' && (
              <p className="text-muted-foreground">When a khata entry has a pay-by day, or an order has a ready day, the saved card shows <em>Add to Google Calendar</em>.</p>
            )}

            {error && <p className="font-semibold text-destructive" role="alert">{error}</p>}
          </div>

          <div className="flex flex-wrap justify-between gap-2 border-t-2 border-foreground bg-card p-4">
            {conn ? (
              <Button variant="destructive" onClick={() => { platform?.disconnect(c.id); setOpen(false); }}>Disconnect</Button>
            ) : <span />}
            <span className="flex gap-2">
              {c.id === 'upi' && <a className="inline-flex items-center gap-1 self-center text-xs underline" href="https://www.npci.org.in/what-we-do/upi/product-overview" target="_blank" rel="noreferrer">About UPI <ExternalLink className="size-3" aria-hidden /></a>}
              <Button onClick={save} disabled={(c.setup === 'upi' && !validVpa(vpa)) || (c.setup === 'sheet' && !validSheetUrl(url))}>
                {conn ? 'Save' : 'Connect'}
              </Button>
            </span>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
