import { LABELS, type LabelKey } from '@kural/core';
import type { Lang } from '@kural/core';
import { cn } from '@/lib/utils';

/**
 * A screen label: the worker's language with English underneath,
 * so a labour officer or a judge can read the same screen.
 *
 * The English is the smaller line, but it is NOT decoration: the worker does not
 * read it, so it exists entirely for whoever else is looking. At 0.7em/70% it
 * measured 3.56:1 against the card on a 390px phone, which fails WCAG AA for
 * body text. Do not dim it back below 0.8em/90% without re-measuring.
 */
export function L({ k, lang, className }: { k: LabelKey; lang: Lang; className?: string }) {
  const [ta, hi, en] = LABELS[k];
  return (
    <span className={cn('flex flex-col leading-tight', className)}>
      <span lang={lang}>{lang === 'ta' ? ta : lang === 'hi' ? hi : en}</span>
      {lang !== 'en' && <span lang="en" className="text-[0.8em] font-normal opacity-90">{en}</span>}
    </span>
  );
}
