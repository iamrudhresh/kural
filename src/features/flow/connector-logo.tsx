import { BookOpen, FileSpreadsheet, FormInput, Receipt, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BRAND } from './brand-marks';

const BUILT_IN: Record<string, typeof BookOpen> = {
  ledger: BookOpen,
  bill: Receipt,
  'fill-form': FormInput,
  seal: ShieldCheck,
  'csv-export': FileSpreadsheet,
};

/**
 * The mark for a connector. Brand marks for the apps (from Simple Icons); a plain
 * wordmark tile where no public mark exists (UPI, Tally) rather than a look-alike.
 */
export function ConnectorLogo({ id, size = 'md', className }: { id: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const box = size === 'sm' ? 'size-6 rounded-md' : size === 'lg' ? 'size-14 rounded-2xl' : 'size-11 rounded-xl';
  const glyph = size === 'sm' ? 'size-3.5' : size === 'lg' ? 'size-8' : 'size-6';
  const brand = BRAND[id];
  if (brand) {
    return (
      <span className={cn('grid shrink-0 place-items-center border-2 border-foreground bg-white', box, className)} aria-hidden>
        <svg viewBox="0 0 24 24" className={glyph} fill={brand.hex}><path d={brand.path} /></svg>
      </span>
    );
  }
  if (id === 'upi' || id === 'tally') {
    const word = id === 'upi' ? 'UPI' : 'Tally';
    return (
      <span
        className={cn('grid shrink-0 place-items-center border-2 border-foreground bg-white font-heading font-extrabold italic', box,
          size === 'sm' ? 'text-[0.5rem]' : size === 'lg' ? 'text-base' : 'text-xs', className)}
        style={{ color: id === 'upi' ? '#097939' : '#1d4f91' }}
        aria-hidden
      >
        {word}
      </span>
    );
  }
  const Icon = BUILT_IN[id] ?? FileSpreadsheet;
  return (
    <span className={cn('grid shrink-0 place-items-center border-2 border-foreground bg-lavender', box, className)} aria-hidden>
      <Icon className={glyph} />
    </span>
  );
}
