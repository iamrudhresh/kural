import { Info, Mic } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { I18N } from '@/lib/i18n';
import type { Lang } from '@/lib/types';
import { cn } from '@/lib/utils';

export function AppHeader({ lang, onLang }: { lang: Lang | null; onLang: (lang: Lang) => void }) {
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-2 bg-primary px-4 py-3 text-primary-foreground print:hidden">
      <div className="flex items-center gap-2.5">
        <span className="grid size-10 place-items-center rounded-full bg-accent text-accent-foreground">
          <Mic className="size-5" aria-hidden />
        </span>
        <div className="leading-tight">
          <div className="text-xl font-bold">{I18N[lang || 'ta'].name}</div>
          <div className="text-xs opacity-80">Kural Saatchi<span className="hidden sm:inline">, voice wage record</span></div>
        </div>
      </div>
      <div className="flex items-center gap-1.5" role="group" aria-label="Language">
        {(['ta', 'hi'] as const).map((code) => (
          <Button
            key={code}
            data-lang={code}
            variant="ghost"
            aria-pressed={lang === code}
            onClick={() => onLang(code)}
            className={cn(
              'h-9 rounded-full border border-white/40 px-3 text-base text-primary-foreground hover:bg-white/15 hover:text-primary-foreground',
              lang === code && 'bg-white text-primary hover:bg-white hover:text-primary',
            )}
          >
            {code === 'ta' ? 'தமிழ்' : 'हिंदी'}
          </Button>
        ))}
        <Link href="/about" aria-label="How it works" className="grid size-9 place-items-center rounded-full hover:bg-white/15">
          <Info className="size-5" aria-hidden />
        </Link>
      </div>
    </header>
  );
}
