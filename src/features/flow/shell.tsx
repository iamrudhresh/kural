'use client';

import { BookOpen, LayoutGrid, Mic, Plug, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/flow', label: 'Speak', ta: 'பேசு', icon: Mic, also: [] as string[] },
  { href: '/flow/store', label: 'Skills', ta: 'திறன்கள்', icon: LayoutGrid, also: ['/flow/studio', '/flow/skills/'] },
  { href: '/flow/connectors', label: 'Connectors', ta: 'இணைப்புகள்', icon: Plug, also: [] },
  { href: '/flow/profile', label: 'Instructions', ta: 'அறிவுரை', icon: SlidersHorizontal, also: [] },
  { href: '/flow/khata', label: 'Books', ta: 'கணக்கு', icon: BookOpen, also: [] },
];

const isHere = (path: string, n: (typeof NAV)[number]) => path === n.href || n.also.some((a) => path.startsWith(a));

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
              <span className="block truncate text-xs text-muted-foreground">Skills, instructions and connectors for Wispr Flow</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-1 sm:flex" aria-label="Flow">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={isHere(path, n) ? 'page' : undefined}
                className={cn('rounded-xl px-3 py-2 text-sm font-semibold hover:bg-lavender', isHere(path, n) && 'bg-foreground text-background hover:bg-foreground')}
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="flex-1 pt-5">{children}</main>
      {/* On a phone the main places sit under the thumb. */}
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-foreground bg-card pb-[env(safe-area-inset-bottom)] sm:hidden" aria-label="Flow">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={isHere(path, n) ? 'page' : undefined}
              className={cn('flex flex-col items-center gap-0.5 py-2 text-xs font-semibold', isHere(path, n) ? 'text-foreground' : 'text-muted-foreground')}
            >
              <n.icon className={cn('size-5', isHere(path, n) && 'rounded-md bg-lavender')} aria-hidden />
              {n.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
