import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Register } from '@/features/landing/register';
import { TrySentence } from '@/features/landing/try-sentence';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Kural Saatchi: a spoken wage record that belongs to the worker',
  description: 'Daily-wage construction workers in Tamil Nadu speak their work and advances in Tamil or Hindi, and keep their own proof of what the maistry owes.',
};

const REPO = 'https://github.com/iamrudhresh/kural-saatchi';

const STEPS = [
  { title: 'Agree the wage out loud', text: "The worker names the job. The maistry can confirm the rate in their own voice, and that clip is kept." },
  { title: 'Speak the day, then say yes', text: 'The app reads back the day, overtime and advance. Nothing spoken is saved until the worker agrees.', image: 'app-readback', alt: 'The app reading back a full day, 2 hours overtime and a 200 rupee advance, with Yes and No buttons' },
  { title: 'Ask what is owed', text: 'The amount due is the biggest thing on the screen, and the app answers aloud when asked.', image: 'app-home', alt: 'The home screen showing 11,200 rupees due, with a large microphone button' },
  { title: 'Show the statement', text: 'A day-by-day account in Tamil and English, ready to print for the maistry, a helpline or the labour office.', image: 'app-statement', alt: 'A day-by-day wage statement in Tamil and English' },
];

const FAULTS = [
  ['Not heard', 'Asks again and keeps the audio, marked to check.'],
  ['Two misses in a row', 'Large day buttons and a number pad appear.'],
  ['Wrong read-back', 'Say no and repeat. A second no opens the buttons.'],
  ['Odd amount', 'An unusual wage, long overtime or large advance is flagged.'],
  ['Correction', 'The old entry is marked replaced, never erased.'],
  ['No Tamil voice on the phone', 'Every reply is also shown as large text.'],
];

const FIGURES = [
  ['32 lakh', "construction workers registered with Tamil Nadu's welfare board.", 'Union federation figure, reported by The Federal, 2020'],
  ['12.17 lakh', "workers from other states on the labour department's register, all trades.", 'DT Next, 2025'],
  ['1,227', 'wage-theft complaints to India Labourline from Kerala in 18 months, most lacking proof.', 'The Hindu, via inkl'],
];

const NOW = ['Tamil and Hindi, mixed with English, in Chrome', 'Spoken read-back with yes or no', 'Wage maths, balance by voice and a printable statement', "Records and recordings saved on the worker's phone"];
const NEXT = ['A phone-call line for keypad phones', 'Odia and Bengali', 'A pilot with 500 workers through a union or helpline', 'Testing the statement with labour officers'];

const wrap = 'mx-auto w-full max-w-6xl px-6';
const h2 = 'text-3xl font-extrabold text-balance md:text-4xl';
const cta = cn(buttonVariants(), 'h-auto bg-accent px-6 py-3 text-lg font-bold text-accent-foreground hover:bg-accent/85');

export default function About() {
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 bg-primary px-6 py-3.5 text-primary-foreground">
        <Link href="/about" className="text-xl font-bold"><span lang="ta" className="mr-2.5 text-accent">குரல் சாட்சி</span>Kural Saatchi</Link>
        <nav className="flex flex-wrap items-center gap-6">
          <a href="#try">Try a sentence</a>
          <a href="#how">How it works</a>
          <a href={REPO}>Code</a>
          <Link href="/" className={cn(cta, 'px-4 py-1.5 text-base')}>Open the app</Link>
        </nav>
      </header>

      <main>
        <section className={cn(wrap, 'grid items-center gap-12 py-16 lg:grid-cols-[1.1fr_0.9fr]')}>
          <div className="space-y-6">
            <h1 className="text-5xl leading-[1.08] font-extrabold text-balance text-primary [font-stretch:85%] md:text-7xl">The maistry says 15 days. Your voice says 19.</h1>
            <p className="max-w-[58ch] text-xl text-muted-foreground">On Tamil Nadu building sites the daily wage is a spoken promise. Kural Saatchi lets the worker record each day in Tamil or Hindi, and keep their own proof of what is owed.</p>
            <p className="flex flex-wrap gap-3">
              {/* A full page load, so the app reads "?demo=1" afresh. */}
              <a href="/?demo=1" id="exampleLink" className={cta}>Open the 19-day example</a>
              <a href="#try" className={cn(buttonVariants({ variant: 'outline' }), 'h-auto border-2 border-primary bg-transparent px-6 py-3 text-lg text-primary')}>Try a sentence</a>
            </p>
            <p className="text-base text-muted-foreground">Free to try. No sign-in and no API key.</p>
          </div>
          <Register />
        </section>

        <section id="try" className="bg-card py-16">
          <div className={cn(wrap, 'space-y-5')}>
            <h2 className={h2}>Say it the way a worker would</h2>
            <p className="max-w-[58ch] text-xl text-muted-foreground">Pick a sentence or write your own. This sends it to the same parser the app uses, running without any AI key.</p>
            <TrySentence />
          </div>
        </section>

        <section id="how" className={cn(wrap, 'py-16')}>
          <h2 className={h2}>From the first day to settlement</h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="mx-auto w-full max-w-72">
                <div className="mb-4 aspect-1/2 overflow-hidden rounded-3xl border-6 border-foreground bg-card">
                  {step.image ? (
                    <Image src={`/img/${step.image}.jpg`} alt={step.alt} width={390} height={780} sizes="288px" className="w-full" />
                  ) : (
                    <div className="flex h-full flex-col justify-center gap-4 p-4">
                      <p className="rounded-2xl rounded-bl-sm bg-background p-4 text-xl font-bold">New work. Maistry Murugan, 800 rupees a day.</p>
                      <p className="rounded-2xl rounded-br-sm bg-accent p-4 text-xl font-bold">Yes, 800.<small className="mt-1 block text-sm font-normal">The maistry, into the same phone</small></p>
                    </div>
                  )}
                </div>
                <h3 className="text-xl font-bold"><span className="text-destructive">{i + 1}. </span>{step.title}</h3>
                <p className="mt-2 text-base">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-primary py-16 text-primary-foreground">
          <div className={wrap}>
            <h2 className={h2}>Building sites are noisy, so mistakes are planned for</h2>
            <ul className="mt-8 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {FAULTS.map(([title, text]) => (
                <li key={title} className="border-t-3 border-accent pt-3"><b className="block text-xl">{title}</b>{text}</li>
              ))}
            </ul>
          </div>
        </section>

        <section className={cn(wrap, 'py-16')}>
          <h2 className={h2}>Who it is for</h2>
          <p className="mt-4 max-w-[58ch] text-xl text-muted-foreground">Helpers, masons, bar benders and painters on sites in Coimbatore, Tiruppur, Chennai and Kancheepuram, both local Tamil workers and migrants.</p>
          <div className="mt-8 grid gap-8 md:grid-cols-3">
            {FIGURES.map(([number, text, source]) => (
              <div key={number}>
                <b className="block text-6xl font-extrabold text-primary [font-stretch:80%]">{number}</b>
                <p>{text}</p>
                <cite className="mt-2 block text-sm text-muted-foreground not-italic">{source}</cite>
              </div>
            ))}
          </div>
        </section>

        <section className={cn(wrap, 'grid gap-6 md:grid-cols-2')}>
          <Card className="border-t-8 border-primary">
            <CardHeader><CardTitle className="text-2xl font-extrabold">Working today</CardTitle></CardHeader>
            <CardContent><ul className="list-disc pl-5">{NOW.map((item) => <li key={item}>{item}</li>)}</ul></CardContent>
          </Card>
          <Card className="border-2 border-dashed border-muted-foreground bg-transparent ring-0">
            <CardHeader><CardTitle className="text-2xl font-extrabold">Planned next</CardTitle></CardHeader>
            <CardContent><ul className="list-disc pl-5">{NEXT.map((item) => <li key={item}>{item}</li>)}</ul></CardContent>
          </Card>
        </section>
        <p className={cn(wrap, 'py-6 text-base text-muted-foreground')}>Speech is turned into text by Chrome&apos;s online service, and this app&apos;s server reads that text without saving it. The example record above is made-up demonstration data.</p>
      </main>

      <footer className="bg-primary py-14 text-primary-foreground">
        <div className={cn(wrap, 'space-y-4')}>
          <h2 lang="ta" className={cn(h2, 'text-accent')}>உங்க குரலே உங்க சாட்சி</h2>
          <p>Your voice is your witness.</p>
          <p><Link href="/" className={cta}>Open the app</Link></p>
          <p>Run it yourself: <code className="rounded bg-white/15 px-1.5">docker compose up --build</code>, then open <code className="rounded bg-white/15 px-1.5">localhost:3000</code>.<br />
            <a href={REPO} className="underline">github.com/iamrudhresh/kural-saatchi</a>. Built for Build for Bharat 2026.</p>
        </div>
      </footer>
    </>
  );
}
