'use client';

import { MessageCircle, QrCode as QrIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { upiUrl, validVpa } from '@kural/skills';
import type { Lang } from '@kural/core';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { QrCode } from '@/components/qr-code';

// The two connectors the worker needs on the day the money is owed: a UPI QR for the exact amount due,
// which the maistry scans and approves in his own app, and a WhatsApp message with the sealed totals.
// Nothing here moves money or sends anything by itself. The UPI ID stays on this phone.

const KEY = 'kural.upi';
const T = {
  ta: { ask: 'பாக்கி கேளுங்க', upi: 'உங்க UPI ID', qr: 'மேஸ்திரி ஸ்கேன் செய்து கட்டலாம்', wa: 'WhatsApp-ல் அனுப்பு' },
  hi: { ask: 'बकाया माँगें', upi: 'आपकी UPI ID', qr: 'मिस्त्री स्कैन करके भुगतान करें', wa: 'WhatsApp पर भेजें' },
  en: { ask: 'Ask for what is due', upi: 'Your UPI ID', qr: 'The maistry scans and pays in his own app', wa: 'Send on WhatsApp' },
};

export function DuesPanel(p: { lang: Lang; due: number; days: number; maistry: string; site: string }) {
  const t = T[p.lang] ?? T.en;
  const [vpa, setVpa] = useState('');
  const [showQr, setShowQr] = useState(false);
  useEffect(() => { setVpa(localStorage.getItem(KEY) ?? ''); }, []);
  if (p.due <= 0) return null;
  const ok = validVpa(vpa);
  const amount = `₹${p.due.toLocaleString('en-IN')}`;
  const pay = ok ? upiUrl({ vpa, name: 'Wages', amount: p.due, note: `Wages ${p.site || ''}`.trim() }) : '';
  const who = p.maistry || (p.lang === 'ta' ? 'மேஸ்திரி' : p.lang === 'hi' ? 'ठेकेदार जी' : 'Maistry');
  const d = p.days;
  const lines: Record<string, string[]> = {
    ta: [
      `${who}: ${d} நாள் கூலி பாக்கி ${amount}${p.site ? ` (${p.site})` : ''}.`,
      'ஒவ்வொரு நாளும் குரலில் பதிவு செய்து என் போனில் முத்திரை இடப்பட்டது (Kural Saatchi).',
      pay ? `UPI-ல் கொடுங்கள்: ${pay}` : '',
    ],
    hi: [
      `${who}: ${d} दिन की मज़दूरी बाकी ${amount}${p.site ? ` (${p.site})` : ''}.`,
      'हर दिन आवाज़ से दर्ज और मेरे फ़ोन पर सील किया गया है (Kural Saatchi).',
      pay ? `UPI से भुगतान करें: ${pay}` : '',
    ],
    en: [
      `${who}: wages due ${amount} for ${d} ${d === 1 ? 'day' : 'days'}${p.site ? ` at ${p.site}` : ''}.`,
      'Every day is recorded by voice and sealed on my phone (Kural Saatchi).',
      pay ? `Please pay by UPI: ${pay}` : '',
    ],
  };
  const message = (lines[p.lang] ?? lines.en)
    .filter(Boolean).join('\n');

  return (
    <section className="rounded-2xl border-2 border-foreground bg-card p-4 print:hidden" aria-label={t.ask}>
      <h2 className="font-heading text-lg font-bold">{t.ask} · {amount}</h2>
      <label className="mt-2 grid gap-1 text-sm font-semibold">
        {t.upi}
        <Input
          value={vpa}
          onChange={(e) => { const v = e.target.value.trim(); setVpa(v); localStorage.setItem(KEY, v); }}
          placeholder="name@okaxis"
          className="h-10 text-base font-normal"
          aria-invalid={!!vpa && !ok}
        />
      </label>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="outline" disabled={!ok} onClick={() => setShowQr((v) => !v)}><QrIcon aria-hidden /> UPI QR</Button>
        <a
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1f7a4d] px-3 py-2 text-sm font-semibold text-white"
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle className="size-4" aria-hidden /> {t.wa}
        </a>
      </div>
      {showQr && ok && (
        <div className="mt-3 grid gap-1 text-center">
          <QrCode text={upiUrl({ vpa, name: 'Wages', amount: p.due, note: `Wages ${p.site || ''}`.trim() })} label={`UPI ${amount}`} />
          <p className="text-sm text-muted-foreground">{t.qr}. {amount}</p>
        </div>
      )}
    </section>
  );
}
