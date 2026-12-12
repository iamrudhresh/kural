import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Wave } from '@/components/wave';
import type { Lang } from '@kural/core';

const CHOICES: { code: Lang; name: string; english: string }[] = [
  { code: 'ta', name: 'தமிழ்', english: 'Tamil' },
  { code: 'hi', name: 'हिन्दी', english: 'Hindi' },
  { code: 'en', name: 'English', english: 'English' },
];

/** First run: choose a language. */
export function LanguageScreen({ onLang }: { onLang: (lang: Lang) => void }) {
  return (
    <section id="viewLang" className="mx-auto w-full max-w-xl px-4 pt-8 pb-10 text-center">
      <Wave className="justify-center" />
      <h1 className="mt-3 font-serif text-4xl">மொழி · भाषा<span className="block">Language</span></h1>
      <div className="mt-7 grid gap-4">
        {CHOICES.map((c, i) => (
          <Button
            key={c.code}
            data-lang={c.code}
            variant={i === 0 ? 'voice' : 'outline'}
            onClick={() => onLang(c.code)}
            className="h-auto flex-col gap-1 rounded-3xl py-7 font-heading text-4xl font-bold shadow-hard"
          >
            <span lang={c.code}>{c.name}</span>
            <span className="text-base font-normal">{c.english}</span>
          </Button>
        ))}
      </div>
      <div className="mt-10 rounded-3xl bg-forest px-5 py-7 text-cream">
        <p lang="ta" className="text-2xl font-bold">உங்க குரலே உங்க சாட்சி</p>
        <p lang="hi" className="mt-1 text-2xl font-bold">आपकी आवाज़ ही आपका गवाह</p>
        <p className="mx-auto mt-3 max-w-[36ch]">Speak your day&apos;s work. Keep your own proof of what you are owed.</p>
        <p className="mt-4">
          <Link href="/about" className="font-bold text-lavender underline underline-offset-4">See how it works</Link>
        </p>
      </div>
    </section>
  );
}
