'use client';

import { useEffect, useState } from 'react';
import type { Sealed } from '@kural/evidence';
import { printedSeal } from '@/lib/bundle';
import { QrCode } from './qr-code';

/** Goes on the statement, so a saved copy can later be matched to the paper. */
export function PrintedSeal({ chain }: { chain: readonly Sealed[] }) {
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const seal = printedSeal(chain);
  if (!seal || !origin) return null;
  return (
    <div id="printedSeal" className="flex items-center gap-4 break-inside-avoid">
      <div className="w-32 shrink-0"><QrCode text={`${origin}/verify${seal}`} label="Seal of this statement" /></div>
      <p className="text-xs text-muted-foreground">
        Scan, then choose the saved copy: it says whether the copy still holds seal #{chain.length - 1} printed here.
        <span className="block break-all font-mono">{chain.at(-1)!.hash}</span>
      </p>
    </div>
  );
}
