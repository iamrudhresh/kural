import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Wave } from '@/components/wave';
import { Register } from '@/features/landing/register';
import { TrySentence } from '@/features/landing/try-sentence';
import { VoiceRibbon } from '@/features/landing/voice-ribbon';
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
  ['1,093', 'complaints of unpaid or withheld wages from migrant workers to India Labourline in Kerala in 14 months.', 'The South First, 2024'],
];

const NOW = ['Tamil and Hindi, mixed with English, in Chrome', 'Spoken read-back with yes or no', 'Wage maths, balance by voice and a printable statement', "Records and recordings saved on the worker's phone"];
const NEXT = ['A phone-call line for keypad phones', 'Odia and Bengali', 'A pilot with 500 workers through a union or helpline', 'Testing the statement with labour officers'];

const wrap = 'mx-auto w-full max-w-6xl px-6';
const h2 = 'font-serif text-4xl leading-tight md:text-5xl';
const lead = 'max-w-[58ch] text-lg text-muted-foreground md:text-xl';
const cta = cn(buttonVariants({ variant: 'voice' }), 'h-auto px-6 py-3 text-lg font-bold');

export default function About() {
  return (
    <>
      <header className="sticky top-0 z-20 px-3 pt-3">
        <div className={cn('mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-2xl border-2 border-foreground bg-card py-2.5 pr-2.5 pl-4 shadow-hard-sm')}>
          <Link href="/about" className="font-heading text-xl font-bold"><span lang="ta" className="mr-2.5 rounded-lg bg-lavender px-2 py-0.5">குரல் சாட்சி</span><span className="hidden sm:inline">Kural Saatchi</span></Link>
          <nav className="flex flex-wrap items-center gap-6 text-base font-semibold">
            <a href="#try" className="hidden hover:underline md:inline">Try a sentence</a>
            <a href="#how" className="hidden hover:underline md:inline">How it works</a>
            <a href={REPO} className="hidden hover:underline md:inline">Code</a>
            <Link href="/" className={cn(cta, 'px-4 py-1.5 text-base')}>Open the app</Link>
          </nav>
        </div>
      </header>

      <main>
        {/* The hero runs up behind the floating bar and ends in a curve. */}
        <section className="-mt-20 rounded-b-[2.5rem] bg-foreground pt-20 text-background md:rounded-b-[50%_6rem]">
          <div className={cn(wrap, 'grid items-center gap-12 pt-14 pb-20 lg:grid-cols-[1.15fr_0.85fr] lg:pb-28')}>
            <div className="space-y-6">
              <h1 className="font-serif text-5xl leading-[1.04] md:text-7xl">The maistry says 15 days. Your voice says 19.</h1>
              <p className="max-w-[52ch] text-lg text-background/80 md:text-xl">On Tamil Nadu building sites the daily wage is a spoken promise. Kural Saatchi lets the worker record each day in Tamil or Hindi, and keep their own proof of what is owed.</p>
              <p className="flex flex-wrap gap-3">
                {/* A full page load, so the app reads "?demo=1" afresh. */}
                <a href="/?demo=1" id="exampleLink" className={cn(cta, 'border-background')}>Open the 19-day example</a>
                <a href="#try" className={cn(buttonVariants({ variant: 'outline' }), 'h-auto border-background bg-transparent px-6 py-3 text-lg text-background hover:bg-background/10 hover:text-background')}>Try a sentence</a>
              </p>
              <p className="text-base text-background/70">Free to try. No sign-in and no API key.</p>
            </div>
            <Register />
          </div>
        </section>

        <div className="py-8"><VoiceRibbon /></div>

        <section id="try" className="scroll-mt-20 bg-lavender py-16 md:rounded-t-[3rem] md:rounded-b-[3rem]">
          <div className={cn(wrap, 'space-y-5')}>
            <h2 className={h2}>Say it the way a worker would</h2>
            <p className="max-w-[58ch] text-lg md:text-xl">Pick a sentence or write your own. This sends it to the same parser the app uses, running without any AI key.</p>
            <TrySentence />
          </div>
        </section>

        <section id="how" className={cn(wrap, 'scroll-mt-20 py-20')}>
          <h2 className={h2}>From the first day to settlement</h2>
          <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="mx-auto w-full max-w-72">
                <div className="mb-5 aspect-1/2 overflow-hidden rounded-3xl border-2 border-foreground bg-card shadow-hard">
                  {step.image ? (
                    <Image src={`/img/${step.image}.jpg`} alt={step.alt} width={390} height={780} sizes="288px" className="w-full" />
                  ) : (
                    <div className="flex h-full flex-col justify-center gap-4 p-4">
                      <p className="rounded-2xl rounded-bl-sm border-2 border-foreground bg-lavender p-4 text-xl font-bold">New work. Maistry Murugan, 800 rupees a day.</p>
                      <p className="rounded-2xl rounded-br-sm bg-forest p-4 text-xl font-bold text-cream">Yes, 800.<small className="mt-1 block text-sm font-normal">The maistry, into the same phone</small></p>
                    </div>
                  )}
                </div>
                <h3 className="font-heading text-xl font-bold">{i + 1}. {step.title}</h3>
                <p className="mt-2 text-base text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-forest py-20 text-cream md:rounded-[3rem]">
          <div className={wrap}>
            <h2 className={cn(h2, 'max-w-[22ch]')}>Building sites are noisy, so mistakes are planned for</h2>
            <dl className="mt-10 grid gap-x-12 md:grid-cols-2">
              {FAULTS.map(([title, text]) => (
                <div key={title} className="border-t border-cream/30 py-4">
                  <dt className="font-heading text-xl font-bold text-lavender">{title}</dt>
                  <dd className="mt-1">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className={cn(wrap, 'py-20')}>
          <h2 className={h2}>Who it is for</h2>
          <p className={cn(lead, 'mt-4')}>Helpers, masons, bar benders and painters on sites in Coimbatore, Tiruppur, Chennai and Kancheepuram, both local Tamil workers and migrants.</p>
          <div className="mt-10 grid gap-10 md:grid-cols-3">
            {FIGURES.map(([number, text, source]) => (
              <div key={number}>
                <b className="block font-serif text-6xl font-normal whitespace-nowrap">{number}</b>
                <p className="mt-2">{text}</p>
                <cite className="mt-2 block text-sm text-muted-foreground not-italic">{source}</cite>
              </div>
            ))}
          </div>
        </section>

        <section className={cn(wrap, 'grid gap-8 md:grid-cols-2')}>
          <Card className="shadow-hard">
            <CardHeader><CardTitle className="font-serif text-3xl">Working today</CardTitle></CardHeader>
            <CardContent><ul className="list-disc space-y-1.5 pl-5 text-base">{NOW.map((item) => <li key={item}>{item}</li>)}</ul></CardContent>
          </Card>
          <Card className="border-dashed bg-transparent">
            <CardHeader><CardTitle className="font-serif text-3xl">Planned next</CardTitle></CardHeader>
            <CardContent><ul className="list-disc space-y-1.5 pl-5 text-base">{NEXT.map((item) => <li key={item}>{item}</li>)}</ul></CardContent>
          </Card>
        </section>
        <p className={cn(wrap, 'py-10 text-base text-muted-foreground')}>Speech is turned into text by Chrome&apos;s online service, and this app&apos;s server reads that text without saving it. The example record above is made-up demonstration data.</p>
      </main>

      <footer className="rounded-t-[2.5rem] bg-foreground py-16 text-center text-background md:rounded-t-[50%_5rem]">
        <div className={cn(wrap, 'flex flex-col items-center gap-4')}>
          <Wave className="text-lavender" />
          <h2 lang="ta" className="text-4xl font-bold md:text-5xl">உங்க குரலே உங்க சாட்சி</h2>
          <p className="font-serif text-2xl">Your voice is your witness.</p>
          <p><Link href="/" className={cn(cta, 'border-background')}>Open the app</Link></p>
          <p className="mt-4 text-base text-background/75">Run it yourself: <code className="rounded bg-background/15 px-1.5">docker compose up --build</code>, then open <code className="rounded bg-background/15 px-1.5">localhost:3000</code>.<br />
            <a href={REPO} className="break-all underline">github.com/iamrudhresh/kural-saatchi</a>. Built for Build for Bharat 2026.</p>
        </div>
      </footer>
    </>
  );
}
