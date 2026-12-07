import { LABELS, type LabelKey } from '@kural/core';
import type { Lang } from '@kural/core';
import { cn } from '@/lib/utils';

/**
 * A screen label: the worker's language with English underneath,
 * so a labour officer or a judge can read the same screen.
 */
export function L({ k, lang, className }: { k: LabelKey; lang: Lang; className?: string }) {
  const [ta, hi, en] = LABELS[k];
  return (
    <span className={cn('flex flex-col leading-tight', className)}>
      <span lang={lang}>{lang === 'ta' ? ta : hi}</span>
      <span lang="en" className="text-[0.7em] font-normal opacity-70">{en}</span>
    </span>
  );
}
