'use client';

import { AudioLines, Info } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { I18N } from '@kural/core';
import type { Lang } from '@kural/core';
import { cn } from '@/lib/utils';
import { InstallButton } from '@/features/flow/install-button';
import { TopNav } from '@/features/flow/app-nav';

export function AppHeader({ lang, onLang }: { lang: Lang | null; onLang: (lang: Lang) => void }) {
  return (
    <header className="sticky top-0 z-20 mx-auto w-full max-w-xl px-3 pt-3 md:max-w-5xl print:hidden">
      <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-foreground bg-card py-2 pr-2 pl-2 shadow-hard-sm">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="hidden size-10 shrink-0 place-items-center rounded-xl border-2 border-foreground bg-lavender sm:grid">
            <AudioLines className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 leading-tight">
            <div className="truncate font-heading text-lg font-bold">{I18N[lang || 'ta'].name}</div>
            <div className="truncate text-xs text-muted-foreground">Kural Saatchi<span className="hidden sm:inline"> · on Kural</span></div>
          </div>
        </div>
        <TopNav />
        <div className="flex shrink-0 items-center gap-1.5">
          <InstallButton />
          <div className="flex rounded-xl border-2 border-foreground p-0.5" role="group" aria-label="Language · மொழி">
            {(['ta', 'hi', 'en'] as const).map((code) => (
              <Button
                key={code}
                data-lang={code}
                variant="ghost"
                aria-pressed={lang === code}
                onClick={() => onLang(code)}
                className={cn(
                  'h-8 rounded-lg border-0 px-2 text-sm',
                  lang === code && 'bg-foreground text-background hover:bg-foreground hover:text-background',
                )}
              >
                <span className="sm:hidden">{code === 'ta' ? 'த' : code === 'hi' ? 'हि' : 'EN'}</span>
                <span className="hidden sm:inline">{code === 'ta' ? 'தமிழ்' : code === 'hi' ? 'हिंदी' : 'EN'}</span>
              </Button>
            ))}
          </div>
          <Link href="/about" aria-label="How it works" className="grid size-9 place-items-center rounded-xl hover:bg-lavender">
            <Info className="size-5" aria-hidden />
          </Link>
        </div>
      </div>
    </header>
  );
}
