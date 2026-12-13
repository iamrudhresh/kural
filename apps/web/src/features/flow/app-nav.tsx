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

/** The thumb bar. On / and /verify it shows at every width; inside /flow the header carries it on wide screens. */
export function BottomNav({ always = false }: { always?: boolean }) {
  const path = usePathname();
  return (
    <>
      <div className={cn('h-20 print:hidden', !always && 'sm:hidden')} aria-hidden />
      <nav
        className={cn('fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur print:hidden', !always && 'sm:hidden')}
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
