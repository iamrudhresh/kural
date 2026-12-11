'use client';

import { BookOpen, FilePenLine, LayoutGrid, Mic, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/flow', label: 'Speak', ta: 'பேசு', icon: Mic },
  { href: '/flow/store', label: 'Skills', ta: 'திறன்கள்', icon: LayoutGrid },
  { href: '/flow/studio', label: 'Studio', ta: 'உருவாக்கு', icon: FilePenLine },
  { href: '/flow/profile', label: 'Instructions', ta: 'அறிவுரை', icon: SlidersHorizontal },
  { href: '/flow/khata', label: 'Books', ta: 'கணக்கு', icon: BookOpen },
];

export function FlowShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-3 pb-24 sm:pb-8">
      <header className="sticky top-0 z-20 pt-3">
        <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-foreground bg-card px-3 py-2 shadow-hard-sm">
          <Link href="/flow" className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border-2 border-foreground bg-lavender font-heading text-lg font-bold" aria-hidden>
              F
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-heading text-lg font-bold">Flow for Small Business</span>
              <span className="block truncate text-xs text-muted-foreground">Skills on top of Wispr Flow · built on Kural Saatchi</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-1 sm:flex" aria-label="Flow">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={path === n.href ? 'page' : undefined}
                className={cn('rounded-xl px-3 py-2 text-sm font-semibold hover:bg-lavender', path === n.href && 'bg-foreground text-background hover:bg-foreground')}
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="flex-1 pt-5">{children}</main>
      {/* On a phone the five places sit under the thumb. */}
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-foreground bg-card pb-[env(safe-area-inset-bottom)] sm:hidden" aria-label="Flow">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={path === n.href ? 'page' : undefined}
              className={cn('flex flex-col items-center gap-0.5 py-2 text-xs font-semibold', path === n.href ? 'text-foreground' : 'text-muted-foreground')}
            >
              <n.icon className={cn('size-5', path === n.href && 'rounded-md bg-lavender')} aria-hidden />
              {n.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
