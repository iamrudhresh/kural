'use client';

import { Check, Mic, RotateCcw, Send, ShieldCheck, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CONNECTORS, describeProfile, rupees } from '@kural/skills';
import type { Turn } from '@/lib/flow/platform';
import { browserVoice } from '@/lib/voice';
import { Button } from '@/components/ui/button';
import { Wave } from '@/components/wave';
import { cn } from '@/lib/utils';
import { customSkillsOf } from '@/lib/flow/platform';
import { nativeRupees } from '@/lib/flow/native-num';
import { Effects } from './effects';
import { WhatHappened } from './layers';
import { usePlatform } from './use-platform';

// Sentences to try, one per skill. Kept here rather than read from the skill bodies,
// so showing them does not load every skill (which would defeat progressive loading).
const TRY: Record<string, { say: string; note: string }[]> = {
  khata: [
    { say: 'Murugan 2 kilo arisi, ennai, 340 rupees, Friday tharuvaan', note: 'Tanglish khata' },
    { say: 'Selvi akka 500 rupees koduthaanga', note: 'a payment' },
    { say: 'How much does Murugan owe?', note: 'a question' },
  ],
  'sale-bill': [{ say: 'Ek kilo dal aur tel becha, 260 rupaye, GPay', note: 'Hinglish bill' }],
  'gst-invoice': [{ say: 'GST bill for Selvi, 10 bags cement, 11,800 rupees, 18 percent', note: 'GST invoice' }],
  'wage-witness': [{ say: 'இன்னைக்கு முழு நாள், 200 அட்வான்ஸ்', note: 'Tamil wage day' }],
  'civic-grievance': [{ say: 'No water in ward 12 for 3 days, call 9841234567', note: 'civic' }],
  'symptom-intake': [{ say: 'Fever since 3 days, age 34', note: 'health desk' }],
  'spoken-quiz': [{ say: 'Kavya answer 42', note: 'classroom' }],
};

const LISTEN: Record<string, string> = { ta: 'ta-IN', hi: 'hi-IN', en: 'en-IN' };

/** Who heard the sentence, said plainly. Shown because "which engine" is a fair question. */
const HEARD_BY: Record<string, string> = {
  sarvam: 'Heard by Sarvam (Indian-language speech)',
  bhashini: 'Heard by Bhashini (Indian-language speech)',
  server: 'Heard by the speech server',
  browser: 'Heard by this browser',
};

/** How many times one tap of the mic listens again: a yes/no, or a missing detail then a yes/no. */
const FOLLOW_UPS = 3;

function ValueRows({ turn, lang }: { turn: Turn; lang: string }) {
  const fields = Object.entries(turn.result.values);
  if (!fields.length) return null;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {fields.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k.replace(/_/g, ' ')}</dt>
          <dd className="font-semibold">
            {typeof v === 'number' && /amount|advance|rate|total|tax/.test(k) ? (
              <>
                {rupees(v)}
                {nativeRupees(v, lang) && <span className="ml-2 font-heading text-base" lang={lang}>{nativeRupees(v, lang)}</span>}
              </>
            ) : String(v)}
            {turn.result.sources[k] && <span className="ml-2 text-xs font-normal text-muted-foreground">· {turn.result.sources[k]}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Runner() {
  const [state, platform] = usePlatform();
  const [text, setText] = useState('');
  // What the mic is waiting for: a sentence, or the answer to a read-back or a question.
  const [listening, setListening] = useState<null | 'sentence' | 'answer' | 'detail'>(null);
  const [note, setNote] = useState('');
  const [heardBy, setHeardBy] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const turn = state.turn;
  const lang = state.data.profile.readbackLang;

  function send(value = text) {
    if (!platform || !value.trim()) return;
    platform.say(value);
    setText('');
    setNote('');
  }

  /** Listen once. Returns what was heard, or null after saying why not. */
  async function hear(waitingFor: 'sentence' | 'answer' | 'detail'): Promise<string | null> {
    setListening(waitingFor);
    const heard = await browserVoice.listen(LISTEN[lang] ?? 'en-IN', 'codemix');
    setListening(null);
    if (heard.transcript) {
      setHeardBy(HEARD_BY[heard.heardBy ?? ''] ?? '');
      return heard.transcript;
    }
    if (heard.error === 'not-allowed') setNote('The microphone is blocked for this site.');
    else if (waitingFor === 'sentence') setNote('Nothing was heard. Try again, or type.');
    else setNote(waitingFor === 'answer' ? 'Tap Yes or No, or tap the mic and say it.' : 'Answer in the box, or tap the mic.');
    return null;
  }

  // One tap, hands-free: say the sentence, hear it read back, say "aamaa". The phone waits for
  // its own voice to finish before listening, and anything tapped or typed meanwhile wins.
  async function mic() {
    if (!platform) return;
    // A second tap ends the sentence now.
    if (listening) return browserVoice.stop?.();
    if (!browserVoice.canListen() && !browserVoice.canRecord()) {
      setNote('This browser cannot use the microphone. Dictate into the box with the phone voice keyboard instead.');
      box.current?.focus();
      return;
    }
    setNote('');
    const first = await hear('sentence');
    if (!first) return;
    // Show what was heard in the box first, so the person sees their own words.
    setText(first);
    setNote(`Heard: “${first}”`);
    await new Promise((r) => setTimeout(r, 350));
    let turn = platform.say(first);
    setText('');
    for (let i = 0; i < FOLLOW_UPS && turn && (turn.phase === 'readback' || turn.phase === 'asking'); i++) {
      await platform.spoken();
      if (platform.getState().turn !== turn) return; // answered by a tap meanwhile
      await new Promise((r) => setTimeout(r, 250)); // let the speaker fall quiet
      const reply = await hear(turn.phase === 'readback' ? 'answer' : 'detail');
      if (!reply || platform.getState().turn !== turn) return;
      turn = platform.say(reply);
    }
  }

  const installed = state.data.installed;
  // Skills written in the Studio are already loaded on this phone; their first example is the hint.
  const custom = customSkillsOf(state.data);
  // The wage witness is the product; its sentence comes first.
  const tries = [...installed].sort((a, b) => Number(b === 'wage-witness') - Number(a === 'wage-witness')).flatMap((id) => {
    const own = custom.find((c) => c.meta.id === id);
    if (own) return own.examples.slice(0, 1).map((e) => ({ say: e.say, note: `${own.meta.name}, yours`, id }));
    return (TRY[id] ?? []).map((t) => ({ ...t, id }));
  });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section aria-label="Speak" className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4">
        <div className="rounded-2xl border-2 border-foreground bg-card p-4 shadow-hard">
          <label htmlFor="flow-say" className="font-heading text-lg font-bold">
            Say it once
            <span className="ml-2 text-sm font-normal text-muted-foreground">ஒரு முறை சொல்லுங்கள் · एक बार बोलिए</span>
          </label>
          <p className="mt-1 text-sm text-muted-foreground">
            Tap the mic and speak, dictate with any voice keyboard (Wispr Flow works too), or type. Tamil, Hindi, English or mixed.
          </p>
          <textarea
            id="flow-say"
            ref={box}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            rows={3}
            placeholder="innaikku full day, 200 advance"
            className="mt-3 w-full resize-none rounded-xl border-2 border-foreground bg-background px-3 py-2 text-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="lg" onClick={() => send()} disabled={!text.trim()} className="h-11 px-4">
              <Send aria-hidden /> Send
            </Button>
            <Button size="lg" variant="voice" onClick={mic} aria-pressed={Boolean(listening)} className="h-11 px-4">
              {listening ? <Wave live className="h-5" /> : <Mic aria-hidden />}{' '}
              {listening === 'answer' ? 'Say yes or no' : listening === 'detail' ? 'Say the missing part' : listening ? 'Listening' : 'Mic'}
            </Button>
            {note && <span className="text-sm text-muted-foreground" role="status">{note}</span>}
            {!note && heardBy && <span className="text-xs text-muted-foreground" role="status">{heardBy}</span>}
          </div>
          {tries.length > 0 && (
            <div className="mt-4">
              <div className="text-xs font-semibold text-muted-foreground">Try one</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {tries.map((t) => (
                  <button
                    key={t.say}
                    type="button"
                    onClick={() => send(t.say)}
                    className="rounded-full border-2 border-foreground bg-background px-3 py-1 text-left text-sm hover:bg-lavender"
                  >
                    {t.say} <span className="text-xs text-muted-foreground">· {t.note}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {turn && <TurnCard turn={turn} />}

        {!turn && (
          <div className="rounded-2xl border-2 border-dashed border-border p-4 text-sm text-muted-foreground">
            The read-back appears here. Nothing is written to your books until you say <strong>yes</strong>, <strong>aamaa</strong>, <strong>seri</strong> or <strong>haan</strong>.
          </div>
        )}

        {state.data.activity.length > 0 && (
          <div className="rounded-2xl border-2 border-foreground bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading font-bold">Saved today</h2>
              <Link href="/flow/khata" className="text-sm font-semibold underline-offset-4 hover:underline">Open books</Link>
            </div>
            <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-1 text-sm">
              {state.data.activity.slice(0, 5).map((a) => (
                <li key={a.at} className="flex min-w-0 justify-between gap-3">
                  <span className="min-w-0 truncate">{a.summary}</span>
                  <span className="shrink-0 text-muted-foreground">{a.skill}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-label="How it was handled" className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
        <LoadedNow />
        <div className="flex items-baseline justify-between">
          <h2 className="font-heading text-lg font-bold">What happened</h2>
          {turn && (
            <span className="text-xs text-muted-foreground">
              looked at {turn.result.loaded.headers} skills · opened {turn.result.loaded.bodies.length || 'none'}
            </span>
          )}
        </div>
        <WhatHappened trace={turn?.result.trace ?? null} />
      </section>
    </div>
  );
}

function TurnCard({ turn }: { turn: Turn }) {
  const [state, platform] = usePlatform();
  const r = turn.result;
  const card = useRef<HTMLElement>(null);
  // The read-back is the moment that matters; on a laptop it starts below the fold.
  useEffect(() => { card.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [turn.heard, turn.phase]);
  const tone =
    turn.phase === 'saved' ? 'bg-[#e3f4ea]' : turn.phase === 'readback' ? 'bg-lavender' : turn.phase === 'answered' ? 'bg-[#fff1d6]' : 'bg-card';
  return (
    <article ref={card} className={cn('scroll-mt-24 rounded-2xl border-2 border-foreground p-4 shadow-hard', tone)} aria-live="polite">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full border-2 border-foreground bg-card px-2 py-0.5 font-semibold">{r.skill ? r.skill.name : 'No skill'}</span>
        {r.skill?.proof === 'seal' && (
          <span className="inline-flex items-center gap-1 rounded-full border-2 border-foreground bg-card px-2 py-0.5 font-semibold">
            <ShieldCheck className="size-3.5" aria-hidden /> sealed in Kural Saatchi
          </span>
        )}
        <span className="text-muted-foreground">heard: “{turn.heard}”</span>
      </div>
      <p className="mt-3 font-heading text-2xl leading-snug font-bold" lang={r.sayLang}>{turn.say}</p>

      {turn.phase === 'readback' && (
        <>
          <div className="mt-3"><ValueRows turn={turn} lang={state.data.profile.readbackLang} /></div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button size="lg" className="h-12 text-base" onClick={() => platform?.confirm()}>
              <Check aria-hidden /> Yes, save · ஆமா
            </Button>
            <Button size="lg" variant="outline" className="h-12 text-base" onClick={() => platform?.reject()}>
              <X aria-hidden /> No · இல்லை
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Or say “yes” / “aamaa” / “haan”: after the mic, the app listens for it by itself.</p>
        </>
      )}

      {turn.phase === 'asking' && <p className="mt-2 text-sm text-muted-foreground">Answer in the box. It is added to what you said.</p>}

      {turn.phase === 'choose' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {r.route.candidates.slice(0, 3).map((c) => (
            <Button key={c.meta.id} variant="outline" onClick={() => platform?.say(turn.heard, { pinned: c.meta.id })}>
              {c.meta.name}
            </Button>
          ))}
        </div>
      )}

      {turn.phase === 'none' && (
        <p className="mt-2 text-sm">
          No skill that is switched on knows this: {r.loaded.headers} skill {r.loaded.headers === 1 ? 'header was' : 'headers were'} read and none matched.
          Shop sentences (khata, bills) need an add-on: <Link href="/flow/store" className="font-semibold underline">switch one on in the Skill Store</Link>.
        </p>
      )}

      {turn.effects.length > 0 && <Effects effects={turn.effects} />}

      {(turn.phase === 'saved' || turn.phase === 'answered' || turn.phase === 'idle') && (
        <Button variant="ghost" className="mt-3" onClick={() => platform?.clearTurn()}>
          <RotateCcw aria-hidden /> Next
        </Button>
      )}
    </article>
  );
}

/** What this phone has switched on right now: the three layers every sentence goes through. */
function LoadedNow() {
  const [state, platform] = usePlatform();
  if (!platform) return null;
  const skills = platform.installedMetas();
  const connected = Object.keys(state.data.connections)
    .map((id) => CONNECTORS.find((c) => c.id === id)?.name ?? id);
  const row = 'grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2 py-1.5';
  return (
    <div className="rounded-2xl border-2 border-foreground bg-card p-3 text-sm">
      <h2 className="font-heading text-base font-bold">Loaded on this phone</h2>
      <div className="divide-y divide-border">
        <div className={row}>
          <Link href="/flow/store" className="font-semibold underline">Skills</Link>
          <span>{skills.length ? skills.map((m) => m.name).join(' · ') : 'none switched on'}
            <span className="block text-xs text-muted-foreground">Only these headers are read to choose; one body loads.</span></span>
        </div>
        <div className={row}>
          <Link href="/flow/connectors" className="font-semibold underline">Connectors</Link>
          <span>{connected.length ? connected.join(' · ') : 'none connected'}
            <span className="block text-xs text-muted-foreground">Wage seal, statement, UPI dues QR and WhatsApp are built into Today.</span></span>
        </div>
        <div className={row}>
          <Link href="/flow/profile" className="font-semibold underline">Instructions</Link>
          <span>{describeProfile(state.data.profile)}</span>
        </div>
      </div>
    </div>
  );
}
