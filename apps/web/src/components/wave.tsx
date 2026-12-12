import { cn } from '@/lib/utils';

const HEIGHTS = [8, 16, 28, 18, 34, 22, 12];

/** Voice bars. They move only while `live`, so movement always means "I am hearing you". */
export function Wave({ live = false, flip = false, className }: { live?: boolean; flip?: boolean; className?: string }) {
  const heights = flip ? [...HEIGHTS].reverse() : HEIGHTS;
  return (
    <span className={cn('wave', className)} data-live={live || undefined} aria-hidden>
      {heights.map((h, i) => (
        <i key={i} style={{ '--h': `${h}px`, '--d': `${(i % 4) * -0.22}s` } as React.CSSProperties} />
      ))}
    </span>
  );
}
