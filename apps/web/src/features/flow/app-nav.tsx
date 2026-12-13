'use client';

import { LayoutGrid, Mic, Plug, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

// One app, one bar. "Today" is the wage recorder at /, the product. Skills, connectors and settings
// are the engine behind it, and Verify is where anyone checks a sealed record.
export const NAV = [
  { href: '/', label: 'Today', ta: 'இன்று', icon: Mic, also: [] as string[] },
  { href: '/flow', label: 'Skills', ta: 'திறன்கள்', icon: LayoutGrid, also: ['/flow/store', '/flow/studio', '/flow/skills/', '/flow/khata'] },
  { href: '/flow/connectors', label: 'Connectors', ta: 'இணைப்புகள்', icon: Plug, also: [] },
  { href: '/verify', label: 'Verify', ta: 'சரிபார்', icon: ShieldCheck, also: [] },
  { href: '/flow/profile', label: 'Settings', ta: 'அமைப்பு', icon: SlidersHorizontal, also: ['/flow/team'] },
];

export const isHere = (path: string, n: (typeof NAV)[number]) =>
  path === n.href || n.also.some((a) => path.startsWith(a));

/** The same five places in the header, for wide screens (md and up). Phones get BottomNav instead. */
export function TopNav() {
  const path = usePathname();
  return (
    <nav className="hidden items-center gap-1 md:flex" aria-label="App">
      {NAV.map((n) => {
        const here = isHere(path, n);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={here ? 'page' : undefined}
            className={cn('inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-semibold hover:bg-lavender', here && 'bg-foreground text-background hover:bg-foreground')}
          >
            <n.icon className="size-4" aria-hidden />
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** The thumb bar, on phones and small tablets only. From md up the header carries the same places (TopNav). */
export function BottomNav() {
  const path = usePathname();
  return (
    <>
      <div className="h-20 md:hidden print:hidden" aria-hidden />
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden"
        aria-label="App"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          {NAV.map((n) => {
            const here = isHere(path, n);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={here ? 'page' : undefined}
                className={cn('flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold leading-tight', here ? 'text-primary' : 'text-muted-foreground')}
              >
                <n.icon className={cn('size-5 rounded-md', here && 'bg-lavender')} aria-hidden />
                <span>{n.label}</span>
                <span className="text-[10px] font-normal">{n.ta}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
