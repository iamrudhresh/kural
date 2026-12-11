'use client';

import { Check, Mic, PanelRight, Send, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePlatform } from '@/features/flow/use-platform';
import { fillForm, readFormFields } from '@/lib/flow/dom-form';
import { browserVoice } from '@/lib/voice';

const EXAMPLE = 'name Kannan Pillai, mobile 98412 34567, age 71, scheme old age pension, address 4 Gandhi Street Madurai';

export default function DemoForm() {
  const [state, platform] = usePlatform();
  const form = useRef<HTMLFormElement>(null);
  const [text, setText] = useState('');
  const [filled, setFilled] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const turn = state.turn;

  function send(value = text) {
    if (!platform || !form.current || !value.trim()) return;
    const { fields } = readFormFields(form.current);
    // Pinned to the any-form skill: on this page the open form is the task.
    platform.say(value, { channel: 'side-panel', url: window.location.href, pageFields: fields, pinned: 'any-form' });
    setText('');
    setFilled(0);
  }

  function yes() {
    const done = platform?.confirm();
    const fill = done?.effects.find((e) => e.type === 'fill');
    if (fill && fill.type === 'fill' && form.current) setFilled(fillForm(readFormFields(form.current).boxes, fill.values));
  }

  async function mic() {
    if (!browserVoice.canListen()) return;
    const heard = await browserVoice.listen('en-IN', 'codemix');
    if (heard.transcript) send(heard.transcript);
  }

  const pending = turn?.phase === 'readback' && turn.result.skill?.id === 'any-form';

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section>
        <p className="inline-block rounded-md bg-marigold/40 px-2 py-0.5 text-xs font-semibold">DEMO FORM · not a government site · nothing is sent anywhere</p>
        <h1 className="mt-2 font-serif text-3xl">Pension application (sample)</h1>
        <p className="text-sm text-muted-foreground">A stand-in for the long forms people are asked to fill. Flow reads the boxes on the page; it was never told about this form.</p>
        <form
          ref={form}
          className="mt-4 grid gap-3 rounded-2xl border-2 border-foreground bg-card p-4"
          onSubmit={(e) => { e.preventDefault(); setSubmitted(true); }}
        >
          <label className="grid gap-1 text-sm font-semibold" htmlFor="fullname">Full name *</label>
          <Input id="fullname" name="fullname" required className="h-10 text-base" />
          <label className="grid gap-1 text-sm font-semibold" htmlFor="mobile">Mobile number *</label>
          <Input id="mobile" name="mobile" type="tel" required className="h-10 text-base" />
          <label className="grid gap-1 text-sm font-semibold" htmlFor="age">Age</label>
          <Input id="age" name="age" type="number" className="h-10 text-base" />
          <label className="grid gap-1 text-sm font-semibold" htmlFor="scheme">Pension scheme</label>
          <select id="scheme" name="scheme" className="h-10 rounded-xl border-2 border-foreground bg-background px-2 text-base">
            <option value="">Choose…</option>
            <option value="oap">Old age pension</option>
            <option value="wp">Widow pension</option>
            <option value="dp">Disability pension</option>
          </select>
          <label className="grid gap-1 text-sm font-semibold" htmlFor="address">Address</label>
          <textarea id="address" name="address" rows={2} className="rounded-xl border-2 border-foreground bg-background px-3 py-2 text-base" />
          <Button type="submit" size="lg" className="mt-2 h-11 justify-self-start">Submit (you press this, never Flow)</Button>
          {submitted && <p role="status" className="text-sm font-semibold">Submitted on this page only. Nothing left your phone.</p>}
        </form>
      </section>

      {/* What the Chrome side panel looks like, here in the page so it works on a phone too. */}
      <aside className="h-fit rounded-2xl border-2 border-foreground bg-lavender p-4 shadow-hard lg:sticky lg:top-24" aria-label="Flow side panel">
        <div className="flex items-center gap-2 font-heading font-bold"><PanelRight className="size-5" aria-hidden /> Flow side panel</div>
        <p className="mt-1 text-sm">Dictate with Wispr Flow. Say the box names you can see.</p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
          rows={4}
          aria-label="Say what goes in the form"
          placeholder={EXAMPLE}
          className="mt-2 w-full rounded-xl border-2 border-foreground bg-background px-3 py-2"
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <Button onClick={() => send()} disabled={!text.trim()}><Send aria-hidden /> Send</Button>
          <Button variant="outline" onClick={mic}><Mic aria-hidden /> Mic</Button>
          <Button variant="ghost" onClick={() => send(EXAMPLE)}>Try the example</Button>
        </div>
        {turn && turn.result.skill?.id === 'any-form' && (
          <div className="mt-3 rounded-xl border-2 border-foreground bg-card p-3" aria-live="polite">
            <p className="text-sm font-semibold">{turn.say}</p>
            {pending && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button onClick={yes}><Check aria-hidden /> Yes, fill</Button>
                <Button variant="outline" onClick={() => platform?.reject()}><X aria-hidden /> No</Button>
              </div>
            )}
            {filled > 0 && <p className="mt-2 text-sm">Filled {filled} boxes. Check them, then press Submit yourself.</p>}
          </div>
        )}
      </aside>
    </div>
  );
}
