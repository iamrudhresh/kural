'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { Understanding } from '@/lib/types';

const SAMPLES = [
  'Innikku full day velai, rendu mani neram overtime, 200 advance vaanginen',
  'இன்னைக்கு அரை நாள், irunooru advance',
  'आज पूरा दिन काम किया, दो घंटे ओवरटाइम, 200 एडवांस लिया',
  'New work. Maistry Murugan, Avinashi Road site, 800 rupees a day',
  'Murugan evvalavu baaki?',
];

const DAY: Record<number, string> = { 1: 'Full day', 0.5: 'Half day', 0: 'No work' };
const MEANING: Record<Understanding['intent'], string> = {
  new_job: 'New job', daily_entry: "Day's work", payment: 'Payment', balance: 'Balance question',
  statement: 'Statement request', undo: 'Delete last entry', yes: 'Yes', no: 'No', unknown: 'Not understood',
};

function fields(r: Understanding) {
  const list: [string, string][] = [['Meaning', MEANING[r.intent]]];
  if (r.day !== null) list.push(['Day', DAY[r.day]]);
  if (r.overtime_hours) list.push(['Overtime', `${r.overtime_hours} h`]);
  if (r.advance) list.push(['Money received', `₹${r.advance.toLocaleString('en-IN')}`]);
  if (r.maistry) list.push(['Maistry', r.maistry]);
  if (r.site) list.push(['Site', r.site]);
  if (r.rate) list.push(['Daily wage', `₹${r.rate.toLocaleString('en-IN')}`]);
  return list;
}

/** Sends a sentence to the same parser the app uses. */
export function TrySentence() {
  const [text, setText] = useState(SAMPLES[0]);
  const [result, setResult] = useState<Understanding | null>(null);
  const [message, setMessage] = useState('Reading…');
  const latest = useRef(0);

  async function read(sentence: string) {
    const request = ++latest.current;
    setMessage('Reading…');
    setResult(null);
    try {
      const res = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: sentence, maistries: ['Murugan'] }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const parsed: Understanding = await res.json();
      if (request !== latest.current) return;
      setResult(parsed);
      setMessage(parsed.intent === 'unknown' ? 'In the app, a second miss opens large buttons instead.' : '');
    } catch {
      if (request === latest.current) setMessage('The parser could not be reached. Check your connection and press Read it again.');
    }
  }

  // Show one worked result so the section is never empty.
  useEffect(() => { void read(SAMPLES[0]); }, []);

  return (
    <div className="space-y-5">
      <div id="samples" className="flex flex-wrap gap-2">
        {SAMPLES.map((sample) => (
          <Button key={sample} variant="outline" className="h-auto max-w-full shrink rounded-2xl bg-background px-4 py-2 text-left text-base whitespace-normal"
            onClick={() => { setText(sample); void read(sample); }}>
            {sample}
          </Button>
        ))}
      </div>
      <form className="flex flex-wrap gap-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void read(text.trim()); }}>
        <Input aria-label="Sentence" value={text} maxLength={500} autoComplete="off" onChange={(e) => setText(e.target.value)}
          className="h-12 min-w-0 flex-1 basis-80 border-2 border-primary text-lg md:text-lg" />
        <Button type="submit" className="h-12 bg-accent px-6 text-lg font-bold text-accent-foreground hover:bg-accent/85">Read it</Button>
      </form>
      <div id="result" aria-live="polite" className="flex min-h-24 flex-wrap gap-3">
        {result && fields(result).map(([name, value]) => (
          <Card key={name} className="flex-1 basis-40 border-b-4 border-primary bg-muted">
            <CardContent>
              <div className="text-sm text-muted-foreground">{name}</div>
              <div className="text-2xl font-bold break-words">{value}</div>
            </CardContent>
          </Card>
        ))}
        {message && <p className="basis-full text-muted-foreground">{message}</p>}
      </div>
    </div>
  );
}
