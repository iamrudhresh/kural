'use client';

// The signer's side: the maistry, or a co-worker as witness. No install and no
// account. The terms arrive in the address fragment, which is never sent to a
// server, and the signing key is made on this phone and cannot leave it.

import { useEffect, useState } from 'react';
import { Check, Copy, Volume2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QrCode } from '@/components/qr-code';
import {
  DeviceKeyNotPersisted, countersign, decodeRequest, encodeAnswer, getOrCreateDeviceKey,
  type DeviceKey, type SignRequest, type SignVerdict,
} from '@kural/evidence';

const KEPT = 'kural-saatchi-signed';

type Copy_ = { request: SignRequest; verdict: SignVerdict; at: string; keyId: string; answer: string };

const loadCopies = (): Copy_[] => {
  try {
    return JSON.parse(localStorage.getItem(KEPT) || '[]');
  } catch {
    return [];
  }
};

const sentences = (r: SignRequest) => {
  const name = r.maistry || '?';
  const site = r.site ? `${r.site}, ` : '';
  const witness = r.role === 'witness';
  return {
    ta: `${site}${name}: ஒரு நாள் சம்பளம் ${r.rate} ரூபாய்.${witness ? ' நீங்க இதுக்கு சாட்சி.' : ''}`,
    hi: `${site}${name}: एक दिन की मज़दूरी ${r.rate} रुपये।${witness ? ' आप इसके गवाह हैं।' : ''}`,
    en: `${site}${name}: the wage is ₹${r.rate} a day.${witness ? ' You are signing as a witness.' : ''}`,
  };
};

function speak(text: string, lang: string) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  speechSynthesis.speak(u);
}

export default function SignPage() {
  const [request, setRequest] = useState<SignRequest | null | undefined>(undefined);
  const [done, setDone] = useState<Copy_ | null>(null);
  const [copies, setCopies] = useState<Copy_[]>([]);
  const [warning, setWarning] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const read = () => {
      setRequest(decodeRequest(window.location.hash.slice(1)));
      setDone(null);
      setCopies(loadCopies());
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const sign = async (verdict: SignVerdict) => {
    if (!request || busy) return;
    setBusy(true);
    let key: DeviceKey;
    try {
      key = await getOrCreateDeviceKey();
    } catch (e) {
      if (!(e instanceof DeviceKeyNotPersisted)) {
        setBusy(false);
        return setWarning('This phone could not make a signing key. Open the link in Chrome or Safari.');
      }
      key = e.key;
      setWarning('This browser will not keep your key. Open the link in Chrome or Safari if you can.');
    }
    const at = new Date().toISOString();
    const answer = encodeAnswer(await countersign(request, verdict, key, at));
    const copy = { request, verdict, at, keyId: key.keyId, answer };
    const next = [copy, ...loadCopies()].slice(0, 20);
    try {
      localStorage.setItem(KEPT, JSON.stringify(next));
    } catch {
      /* the answer is still shown; only the kept copy is lost */
    }
    setCopies(next);
    setDone(copy);
    setBusy(false);
  };

  const verdictWord = (v: SignVerdict) => (v === 'agree' ? 'Agreed / ஒப்புக்கொண்டேன்' : 'Refused / ஒப்புக்கவில்லை');
  const text = request ? sentences(request) : null;

  return (
    <main className="mx-auto w-full max-w-xl space-y-4 p-4">
      <h1 className="font-serif text-3xl">குரல் சாட்சி · Sign the wage</h1>
      {warning && <p role="alert" className="text-sm text-destructive">{warning}</p>}

      {done ? (
        <section className="space-y-3 text-center">
          <p className={`text-xl font-bold ${done.verdict === 'agree' ? 'text-forest' : 'text-destructive'}`}>{verdictWord(done.verdict)}</p>
          <p>Show this code to the worker. / இதை தொழிலாளிக்கு காட்டுங்க.</p>
          <QrCode text={done.answer} label="Your signed answer" />
          <Button variant="outline" onClick={() => void navigator.clipboard.writeText(done.answer)}><Copy aria-hidden />Copy the code</Button>
        </section>
      ) : request && text ? (
        <section className="space-y-3">
          <p className="rounded-2xl bg-forest p-4 text-center font-serif text-5xl text-cream">₹{request.rate}</p>
          <p className="text-xl">{text.ta}</p>
          <p className="text-xl">{text.hi}</p>
          <p className="text-muted-foreground">{text.en}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => speak(text.ta, 'ta-IN')}><Volume2 aria-hidden />தமிழில் கேளு</Button>
            <Button variant="secondary" onClick={() => speak(text.hi, 'hi-IN')}><Volume2 aria-hidden />हिन्दी में सुनें</Button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Button id="agreeBtn" disabled={busy} className="h-auto py-4 text-lg font-bold whitespace-normal" onClick={() => void sign('agree')}><Check aria-hidden />ஒப்புக்கிறேன் / हाँ / Yes</Button>
            <Button id="refuseBtn" disabled={busy} variant="destructive" className="h-auto py-4 text-lg font-bold whitespace-normal" onClick={() => void sign('refuse')}><X aria-hidden />ஒப்புக்கல / नहीं / No</Button>
          </div>
          <p className="text-sm text-muted-foreground">Either answer is signed with a key kept on this phone, and a copy stays here with you. It shows this phone answered, not who held it.</p>
        </section>
      ) : request === null ? (
        <p>Scan the code on the worker&apos;s phone to see a wage here.</p>
      ) : null}

      {copies.length > 0 && (
        <section className="space-y-1 text-sm">
          <h2 className="font-bold">Your copies / உங்க நகல்</h2>
          {copies.map((c) => (
            <p key={c.answer} className="break-words">
              {new Date(c.at).toLocaleString('en-IN')} · {c.request.maistry || '?'} · ₹{c.request.rate} a day · {verdictWord(c.verdict)} · key {c.keyId}
            </p>
          ))}
        </section>
      )}
    </main>
  );
}
