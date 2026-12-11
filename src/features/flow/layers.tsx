import { BadgeCheck, BookMarked, Cable, MessageSquareText, Radio } from 'lucide-react';
import type { TraceStep } from '@kural/skills';
import { cn } from '@/lib/utils';

export const LAYERS: { id: TraceStep['layer']; name: string; ta: string; icon: typeof Radio; what: string }[] = [
  { id: 'channel', name: 'Channel', ta: 'வழி', icon: Radio, what: 'Where the words arrive: Wispr Flow in this box, the mic, or the Chrome side panel.' },
  { id: 'instructions', name: 'Instructions', ta: 'அறிவுரை', icon: MessageSquareText, what: 'How you want to be spoken to: language, respect, code-mix, length, names.' },
  { id: 'skill', name: 'Skill', ta: 'திறன்', icon: BookMarked, what: 'A file that knows one task. Only its header is read until it is chosen.' },
  { id: 'connector', name: 'Connector', ta: 'இணைப்பு', icon: Cable, what: 'Where it goes after yes: khata, bill, WhatsApp, a form, Kural Saatchi.' },
  { id: 'proof', name: 'Proof', ta: 'சான்று', icon: BadgeCheck, what: 'Nothing is saved until you hear it read back and say yes. Wages are also sealed.' },
];

/** The five layers, and the path one sentence took through them. */
export function LayerTrace({ trace, className }: { trace: TraceStep[] | null; className?: string }) {
  return (
    <ol className={cn('grid gap-2', className)} aria-label="What happened, layer by layer">
      {LAYERS.map((l, i) => {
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
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-xs font-semibold text-muted-foreground">{i + 1}</span>
                <span className="font-heading font-bold">{l.name}</span>
                <span className="text-xs text-muted-foreground">{l.ta}</span>
              </span>
              <span className="block text-sm font-semibold">{step?.title ?? ''}</span>
              <span className="block text-sm text-muted-foreground">{step?.detail ?? l.what}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
