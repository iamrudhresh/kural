'use client';

import { AudioLines, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { usePlatform } from './use-platform';
import { InstallButton } from './install-button';
import { BottomNav, NAV, isHere } from './app-nav';

export function FlowShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [state] = usePlatform();
  const team = state.data.team;
  const onTeam = path.startsWith('/flow/team');
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-3 pb-4 sm:pb-8">
      <header className="sticky top-0 z-20 pt-3">
        <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-foreground bg-card px-3 py-2 shadow-hard-sm">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <span className="hidden size-10 shrink-0 place-items-center rounded-xl border-2 border-foreground bg-lavender sm:grid" aria-hidden>
              <AudioLines className="size-6" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-heading text-lg font-bold">குரல் சாட்சி</span>
              <span className="block truncate text-xs text-muted-foreground">{team ? team.teamName : <>Kural Saatchi<span className="hidden sm:inline"> · on Kural</span></>}</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-1 sm:flex" aria-label="Flow">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={isHere(path, n) ? 'page' : undefined}
                className={cn('inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-semibold hover:bg-lavender', isHere(path, n) && 'bg-foreground text-background hover:bg-foreground')}
              >
                <n.icon className="size-4" aria-hidden />
                {n.label}
              </Link>
            ))}
          </nav>
          <span className="flex shrink-0 items-center gap-2">
          <InstallButton />
          {/* Teams are for an employer's staff phones, not the worker's core task: shown only once a team exists.
              A new phone reaches it from Settings. */}
          {(team || onTeam) && <Link
            href="/flow/team"
            aria-current={onTeam ? 'page' : undefined}
            className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-foreground px-2.5 py-1.5 text-sm font-semibold hover:bg-lavender', onTeam && 'bg-foreground text-background hover:bg-foreground')}
          >
            <Users className="size-4" aria-hidden />
            <span className="hidden lg:inline">{team ? 'Team' : 'Invite your team'}</span>
            <span className="sr-only lg:hidden">Team</span>
          </Link>}
          </span>
        </div>
      </header>
      <main className="flex-1 pt-5">{children}</main>
      <BottomNav />
    </div>
  );
}
