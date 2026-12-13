import { Ear, ListChecks, MessageSquareText, Send, ShieldCheck } from 'lucide-react';
import type { TraceStep } from '@kural/skills';
import { cn } from '@/lib/utils';

// The engine records each turn in five steps (see TraceStep). The screen says them
// in plain words: a shopkeeper needs to see what happened, not our architecture.
const STEPS: { id: TraceStep['layer']; name: string; icon: typeof Ear; idle: string }[] = [
  { id: 'channel', name: 'Heard you', icon: Ear, idle: 'Tap the mic, dictate with any voice keyboard, or type.' },
  { id: 'instructions', name: 'Spoke your way', icon: MessageSquareText, idle: 'Your language, respect and length from Instructions.' },
  { id: 'skill', name: 'Knew the job', icon: ListChecks, idle: 'The right skill is picked from what you said.' },
  { id: 'connector', name: 'Where it goes', icon: Send, idle: 'Your books, WhatsApp, a sheet or the open form.' },
  { id: 'proof', name: 'Waits for your yes', icon: ShieldCheck, idle: 'Nothing is saved, sent or filled before you say yes.' },
];

/** What Flow did with one sentence, step by step. */
export function WhatHappened({ trace, className }: { trace: TraceStep[] | null; className?: string }) {
  return (
    <ol className={cn('grid gap-2', className)} aria-label="What Flow did">
      {STEPS.map((l) => {
        const step = trace?.find((t) => t.layer === l.id);
        return (
          <li
            key={l.id}
            className={cn(
              'relative flex gap-3 rounded-xl border-2 p-3 transition-colors',
              step ? 'border-foreground bg-card' : 'border-dashed border-border bg-transparent',
            )}
          >
            <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg border-2 border-foreground', step ? 'bg-lavender' : 'bg-muted')}>
              <l.icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block font-heading font-bold">{l.name}</span>
              {step && <span className="block text-sm font-semibold">{step.title}</span>}
              <span className="block text-sm text-muted-foreground">{step?.detail ?? l.idle}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
