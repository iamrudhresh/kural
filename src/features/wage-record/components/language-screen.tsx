import Link from 'next/link';
import { Button } from '@/components/ui/button';
import type { Lang } from '@/lib/types';

const CHOICES: { code: Lang; name: string; english: string }[] = [
  { code: 'ta', name: 'தமிழ்', english: 'Tamil' },
  { code: 'hi', name: 'हिंदी', english: 'Hindi' },
];

/** First run: choose a language. */
export function LanguageScreen({ onLang }: { onLang: (lang: Lang) => void }) {
  return (
    <section id="viewLang" className="mx-auto w-full max-w-xl p-4 text-center">
      <h1 className="mt-4 text-3xl font-extrabold">மொழி · भाषा · Language</h1>
      <div className="mt-6 grid gap-4">
        {CHOICES.map((c) => (
          <Button
            key={c.code}
            data-lang={c.code}
            variant="outline"
            onClick={() => onLang(c.code)}
            className="h-auto flex-col gap-0 rounded-2xl border-2 border-primary bg-card py-6 text-4xl font-extrabold text-primary"
          >
            <span lang={c.code}>{c.name}</span>
            <span className="text-base font-normal opacity-70">{c.english}</span>
          </Button>
        ))}
      </div>
      <div className="mt-8 space-y-1">
        <p lang="ta" className="text-2xl font-bold text-primary">உங்க குரலே உங்க சாட்சி</p>
        <p lang="hi" className="text-2xl font-bold text-primary">आपकी आवाज़ ही आपका गवाह</p>
        <p>Speak your day&apos;s work. Keep your own proof of what you are owed.</p>
        <p className="pt-3">
          <Link href="/about" className="font-bold text-primary underline underline-offset-4">See how it works</Link>
        </p>
      </div>
    </section>
  );
}
