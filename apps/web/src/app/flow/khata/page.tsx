'use client';

import { Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { balances, payLine, reminderText, rupees, sameCustomer, tallyXml } from '@kural/skills';
import { Button, buttonVariants } from '@/components/ui/button';
import { exportCsv, whatsapp } from '@/lib/flow/actions';
import { ConnectorLogo } from '@/features/flow/connector-logo';
import { usePlatform } from '@/features/flow/use-platform';
import { cn } from '@/lib/utils';
import { nativeRupees } from '@/lib/flow/native-num';

const day = (ms: number) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export default function Books() {
  const [state, platform] = usePlatform();
  const [open, setOpen] = useState<string | null>(null);
  const { khata, bills, records, profile } = state.data;
  const owed = balances(khata);
  const total = owed.reduce((s, b) => s + Math.max(0, b.due), 0);
  const empty = !khata.length && !bills.length && !records.length;

  const linked = state.data.connections;
  function save(text: string, filename: string, type: string) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    Object.assign(document.createElement('a'), { href: url, download: filename }).click();
    URL.revokeObjectURL(url);
  }
  function download() {
    const e = exportCsv(state.data);
    if (e.type === 'download') save(e.text, e.filename, 'text/csv');
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-4xl">Books · கணக்கு</h1>
          <p className="mt-1 text-muted-foreground">Everything a skill saved after your yes. On this phone only. Nothing is ever rewritten; payments are new lines.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {linked['csv-export'] && (
            <Button variant="outline" onClick={download} disabled={empty}><ConnectorLogo id="csv-export" size="sm" /> CSV for your accountant</Button>
          )}
          {linked.tally && (
            <Button variant="outline" onClick={() => save(tallyXml(bills), 'flow-sales-vouchers.xml', 'application/xml')} disabled={!bills.length}>
              <ConnectorLogo id="tally" size="sm" /> Export for Tally
            </Button>
          )}
          {!khata.length && <Button variant="voice" onClick={() => platform?.loadDemo()}><Sparkles aria-hidden /> Load a sample week</Button>}
        </div>
      </section>

      <section className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label="Owed to you" ta="வரவேண்டியது" value={rupees(total)} native={nativeRupees(total, profile.readbackLang)} big />
        <Stat label="Customers" ta="வாடிக்கையாளர்" value={String(owed.length)} />
        <Stat label="Bills" ta="பில்கள்" value={String(bills.length)} />
      </section>

      <section aria-labelledby="khata-h" className="grid gap-2">
        <h2 id="khata-h" className="font-heading text-xl font-bold">Khata · who owes what</h2>
        {!owed.length && <p className="text-sm text-muted-foreground">No khata yet. Go to Speak and say “Murugan 340 rupees kadan”.</p>}
        <ul className="grid gap-2">
          {owed.map((b) => {
            // The same matching the balance used, so 'Murukan' lines show under Murugan.
            const lines = khata.filter((e) => sameCustomer(e.customer, b.customer));
            return (
              <li key={b.customer} className="rounded-2xl border-2 border-foreground bg-card">
                <button type="button" className="flex w-full items-center justify-between gap-3 p-4 text-left" aria-expanded={open === b.customer} onClick={() => setOpen(open === b.customer ? null : b.customer)}>
                  <span>
                    <span className="font-heading text-lg font-bold">{b.customer}</span>
                    <span className="block text-sm text-muted-foreground">
                      took {rupees(b.credit)} · paid {rupees(b.paid)}{b.nextDue ? ` · pays ${day(new Date(`${b.nextDue}T00:00`).getTime())}` : ''}
                    </span>
                  </span>
                  <span className="grid text-right">
                    <span className={cn('font-heading text-2xl font-bold', b.due > 0 ? 'text-destructive' : 'text-forest')}>{rupees(b.due)}</span>
                    {nativeRupees(b.due, profile.readbackLang) && <span className="text-sm text-muted-foreground" lang={profile.readbackLang}>{nativeRupees(b.due, profile.readbackLang)}</span>}
                  </span>
                </button>
                {open === b.customer && (
                  <div className="border-t-2 border-foreground p-4">
                    <ul className="grid gap-1 text-sm">
                      {lines.map((e) => (
                        <li key={e.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] gap-2">
                          <span className="text-muted-foreground">{day(e.at)}</span>
                          <span className="truncate">{e.kind === 'payment' ? 'paid' : e.items || 'credit'} <span className="text-muted-foreground">· “{e.heard}”</span></span>
                          <span className="font-semibold">{e.kind === 'payment' ? '−' : '+'}{rupees(e.amount)}</span>
                        </li>
                      ))}
                    </ul>
                    {b.due > 0 && linked['whatsapp-share'] && (
                      <a href={whatsapp(reminderText(b, profile.business) + (linked.upi?.vpa ? `\n${payLine(linked.upi.vpa, b.due)}` : ''))} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: 'outline' }), 'mt-3 h-10')}>
                        <ConnectorLogo id="whatsapp-share" size="sm" /> Polite reminder on WhatsApp
                      </a>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {bills.length > 0 && (
        <section aria-labelledby="bills-h" className="grid gap-2">
          <h2 id="bills-h" className="font-heading text-xl font-bold">Bills</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {[...bills].reverse().map((b) => (
              <li key={b.no} className="rounded-2xl border-2 border-foreground bg-card p-4">
                <div className="flex justify-between"><span className="font-semibold">{b.invoice ? `Invoice ${b.invoice.no}` : `Bill #${b.no}`}</span><span className="text-sm text-muted-foreground">{day(b.at)} · {b.mode}</span></div>
                <div className="mt-1 text-sm">{b.items}{b.customer ? ` · ${b.customer}` : ''}</div>
                <div className="mt-1 font-heading text-xl font-bold">{rupees(b.amount)}</div>
                {b.invoice && (
                  <div className="text-sm text-muted-foreground">
                    Taxable {rupees(b.invoice.taxable)} · GST {b.invoice.rate}% {rupees(b.invoice.tax)} ({b.invoice.igst !== undefined ? 'IGST' : 'CGST + SGST'})
                    {b.invoice.gstin ? '' : ' · no GSTIN set'}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {records.length > 0 && (
        <section aria-labelledby="rec-h" className="grid gap-2">
          <h2 id="rec-h" className="font-heading text-xl font-bold">Other records</h2>
          <ul className="grid gap-2">
            {[...records].reverse().map((r) => (
              <li key={r.id} className="rounded-2xl border-2 border-foreground bg-card p-4 text-sm">
                <div className="flex justify-between"><span className="font-semibold">{r.skill}</span><span className="text-muted-foreground">{day(r.at)}</span></div>
                <p className="mt-1">{r.readback.replace(/\s*[^.?!]*\?$/, '')}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!empty && (
        <div>
          <Button variant="destructive" onClick={() => { if (window.confirm('Delete every book on this phone? This cannot be undone.')) platform?.reset(); }}>
            <Trash2 aria-hidden /> Clear this phone
          </Button>
        </div>
      )}
    </div>
  );
}

function Stat({ label, ta, value, native, big }: { label: string; ta: string; value: string; native?: string | null; big?: boolean }) {
  return (
    <div className={cn('min-w-0 rounded-2xl border-2 border-foreground p-3 sm:p-4', big ? 'bg-lavender shadow-hard-sm' : 'bg-card')}>
      <div className="text-xs font-semibold sm:text-sm">{label} <span className="block font-normal text-muted-foreground sm:inline">{ta}</span></div>
      <div className={cn('mt-1 truncate font-heading font-bold', big ? 'text-2xl sm:text-4xl' : 'text-2xl sm:text-3xl')}>{value}</div>
      {native && <div className="truncate text-sm text-muted-foreground">{native}</div>}
    </div>
  );
}
