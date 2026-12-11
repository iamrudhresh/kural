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
  title: 'Kural Saatchi: a spoken record of what was agreed',
  description: "India's informal economy runs on spoken promises. Kural Saatchi turns them into a dated record both sides confirmed by voice, starting with daily-wage construction workers in Tamil Nadu.",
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

// Every figure here is in docs/research/india-wage-evidence.md with its primary source.
const FIGURES = [
  ['5.7 crore', 'workers are registered with state construction welfare boards across India.', 'Ministry of Labour and Employment, via PIB, June 2024'],
  ['58.2%', 'of regular salaried workers outside farming have no written job contract. Casual workers are not even counted in that figure.', 'Periodic Labour Force Survey, Annual Report 2025'],
  ['34 of 38', 'wage-theft cases heard at a legal-aid sitting in Kochi were sent back to the Labour Department for lack of evidence.', 'The South First, January 2024'],
];

const TRADES = [
  { who: 'Worker and maistry', said: 'Full day today, two hours overtime, 200 advance.', built: true, note: 'Built and working now.' },
  { who: 'Shopkeeper and customer', said: 'Rice and oil, 340 rupees, on the book.', built: false, note: 'The udhaar notebook, said aloud by both.' },
  { who: 'Farmer and trader', said: 'Twelve quintals at 2,200, half paid today.', built: false, note: 'The weighment nobody writes down.' },
  { who: 'Worker and household', said: 'Twenty-six days this month, two days leave.', built: false, note: 'Domestic work, agreed monthly and disputed monthly.' },
];

const LANDS = [
  ['The maistry', 'Most disputes end here. A day-by-day account that both of you confirmed is hard to argue with, and asking for it is not an accusation.'],
  ['A helpline', 'India Labourline and state labour helplines recover wages by calling the contractor and mediating. They work far better when the worker can say which days, at what rate.'],
  ['Free legal aid', 'Industrial workmen are a statutory category for free legal services under NALSA, on 15100. Most people owed money never learn this.'],
];

const NOW = ['Tamil and Hindi, mixed with English, in Chrome', 'Indian speech recognition (Sarvam), with the browser as backup', 'Records signed on the phone, and a copy you can check anywhere', 'The maistry or a co-worker can sign, or refuse, on their own phone', 'Opens without internet; speaking still needs it', 'Spoken read-back with yes or no before anything is saved', "The maistry's rate confirmation, recorded in their own voice", 'Wage maths, balance by voice and a printable statement', "Records and recordings saved on the worker's phone"];
const NEXT = ['Kannada, Bengali and Bhojpuri alongside Tamil and Hindi', 'The same record for shop credit and farm sales', 'A phone-call line for keypad phones', 'A pilot with 500 workers through a union or helpline'];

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
            <Link href="/flow" className="hover:underline">Flow for Small Business</Link>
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
              <p className="max-w-[52ch] text-lg text-background/80 md:text-xl">India&apos;s informal economy runs on spoken promises, and the person without paper loses the argument. Kural Saatchi turns what was said into a dated record both sides confirmed out loud. It starts with daily-wage construction workers in Tamil Nadu.</p>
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

        <section className={cn(wrap, 'py-10')}>
          <div className="grid gap-12 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
            <div className="space-y-5">
              <h2 className={h2}>Two people. One phone. Twenty seconds.</h2>
              <p className="text-lg md:text-xl">A wage is not something one person decides. So the record is not something one person writes. The worker says the job and the rate, the app reads it back, and the phone goes to the maistry, who says the rate in their own voice.</p>
              <p className={lead}>Voice typing turns speech into text, and the sound is gone. Here the audio is the point. A clip of the maistry saying &ldquo;yes, 800&rdquo;, dated the day the work began, is the thing that is hard to deny later.</p>
            </div>
            <figure className="space-y-3 rounded-3xl border-2 border-foreground bg-card p-6 shadow-hard">
              <p className="max-w-[26ch] rounded-3xl rounded-bl-md border-2 border-foreground bg-lavender px-5 py-3 text-xl font-bold">New work. Maistry Murugan, Avinashi Road site, 800 rupees a day.</p>
              <p className="ml-auto max-w-[20ch] rounded-3xl rounded-br-md bg-forest px-5 py-3 text-right text-xl font-bold text-cream">Yes, 800.</p>
              <figcaption className="flex items-center gap-3 pt-2 text-base text-muted-foreground">
                <Wave className="shrink-0 scale-75" />
                Both voices, kept on the worker&apos;s phone with the date and time.
              </figcaption>
            </figure>
          </div>
        </section>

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

        <section className={cn(wrap, 'py-10')}>
          <h2 className={h2}>The same record, wherever the deal is spoken</h2>
          <p className={cn(lead, 'mt-4')}>Wages are where we started, because that is the debt that decides whether a family eats. The thing underneath is older and wider: two people agree something out loud, and neither writes it down.</p>
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {TRADES.map((trade) => (
              <li key={trade.who} className={cn('flex flex-col gap-3 rounded-3xl border-2 p-5', trade.built ? 'border-foreground bg-card shadow-hard' : 'border-dashed border-muted-foreground')}>
                <span className={cn('w-fit rounded-lg px-2 py-0.5 text-sm font-bold', trade.built ? 'bg-forest text-cream' : 'bg-muted text-muted-foreground')}>
                  {trade.built ? 'Working today' : 'Same engine, next'}
                </span>
                <h3 className="font-heading text-lg font-bold">{trade.who}</h3>
                <p className="rounded-2xl rounded-bl-sm bg-lavender px-3 py-2 font-serif text-lg">&ldquo;{trade.said}&rdquo;</p>
                <p className="text-base text-muted-foreground">{trade.note}</p>
              </li>
            ))}
          </ul>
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
          <p className={cn(lead, 'mt-4')}>Helpers, masons, bar benders and painters, both local workers and migrants from Odisha, Bihar and Jharkhand. We start on sites in Coimbatore and Tiruppur, because that is where we can sit with people while they use it.</p>
          <div className="mt-10 grid gap-10 md:grid-cols-3">
            {FIGURES.map(([number, text, source]) => (
              <div key={number}>
                <b className="block font-serif text-6xl font-normal whitespace-nowrap">{number}</b>
                <p className="mt-2">{text}</p>
                <cite className="mt-2 block text-sm text-muted-foreground not-italic">{source}</cite>
              </div>
            ))}
          </div>
          <p className="mt-10 max-w-[62ch] text-lg">Nearly a third of Indian women who own a phone cannot read a text message on it. Among women who never went to school, it is nine in ten. A form is not a smaller version of this problem. It is the problem.
            <cite className="mt-2 block text-sm text-muted-foreground not-italic">National Family Health Survey 5, 2019 to 2021</cite>
          </p>
        </section>

        <section className="bg-foreground py-20 text-background md:rounded-[3rem]">
          <div className={wrap}>
            <h2 className={h2}>Where the record goes when talking stops working</h2>
            <p className="mt-4 max-w-[62ch] text-lg text-background/80 md:text-xl">Since November 2025 the Code on Wages puts the burden of proving that wages were paid on the employer. Proving that you worked there at all is still yours. That single gap is the one a worker&apos;s own record closes.</p>
            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {LANDS.map(([title, text], i) => (
                <li key={title} className="border-t border-background/30 pt-4">
                  <h3 className="font-heading text-xl font-bold text-lavender">{i + 1}. {title}</h3>
                  <p className="mt-2 text-background/85">{text}</p>
                </li>
              ))}
            </ol>
            <p className="mt-10 text-base text-background/70">Kural Saatchi does not file anything for the worker and does not claim legal standing. It makes contemporaneous evidence, in their own voice, that they hold and can hand to whoever helps them.</p>
          </div>
        </section>

        <section className={cn(wrap, 'grid gap-8 py-10 md:grid-cols-2')}>
          <Card className="shadow-hard">
            <CardHeader><CardTitle className="font-serif text-3xl">Working today</CardTitle></CardHeader>
            <CardContent><ul className="list-disc space-y-1.5 pl-5 text-base">{NOW.map((item) => <li key={item}>{item}</li>)}</ul></CardContent>
          </Card>
          <Card className="border-dashed bg-transparent">
            <CardHeader><CardTitle className="font-serif text-3xl">Planned next</CardTitle></CardHeader>
            <CardContent><ul className="list-disc space-y-1.5 pl-5 text-base">{NEXT.map((item) => <li key={item}>{item}</li>)}</ul></CardContent>
          </Card>
        </section>
        <p className={cn(wrap, 'pb-10 text-base text-muted-foreground')}>Speech is turned into text by Sarvam AI, an Indian speech service, with Chrome&apos;s online recognition as the backup, so the sound of what is said leaves the phone for that step. This app&apos;s server does not save it. The example record above is made-up demonstration data. Sources for every figure on this page are listed in the repository.</p>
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
