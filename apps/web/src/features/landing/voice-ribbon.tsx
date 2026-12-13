'use client';

import { useEffect, useRef } from 'react';
import { Wave } from '@/components/wave';

const SPOKEN = 'Innikku full day velai, rendu mani neram overtime, 200 advance vaanginen.   ';
const SAVED = 'Full day, 2 hours overtime, ₹200 advance. Right?   ';

/** What the app does, in one line: a spoken sentence goes into the phone and comes back as a read-back. */
export function VoiceRibbon() {
  const spoken = useRef<SVGTextPathElement>(null);
  const saved = useRef<SVGTextPathElement>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const paths = [[spoken.current!, SPOKEN], [saved.current!, SAVED]] as const;
    let frame = requestAnimationFrame(function step(time) {
      for (const [path, sentence] of paths) {
        // Each path holds the sentence four times, so shifting by one copy loops without a gap.
        const copy = path.getComputedTextLength() / 4;
        if (copy) path.setAttribute('startOffset', String(((time * 0.035) % copy) - copy));
      }
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <figure className="relative h-60 overflow-hidden" aria-label={`A worker says: ${SPOKEN.trim()} The app reads back: ${SAVED.trim()}`}>
      <svg viewBox="0 0 1200 240" aria-hidden className="absolute top-0 left-1/2 h-full w-[max(100%,56rem)] -translate-x-1/2">
        <path id="spokenPath" d="M -60 50 C 150 0, 290 235, 600 120" fill="none" />
        <path id="savedPath" d="M 600 120 C 860 25, 990 235, 1260 150" fill="none" stroke="#cdeee6" strokeWidth="46" strokeLinecap="round" />
        <text className="fill-muted-foreground font-serif text-[27px]">
          <textPath ref={spoken} href="#spokenPath">{SPOKEN.repeat(4)}</textPath>
        </text>
        <text className="fill-foreground font-heading text-[21px] font-semibold" dy="7">
          <textPath ref={saved} href="#savedPath">{SAVED.repeat(4)}</textPath>
        </text>
      </svg>
      <span className="absolute top-1/2 left-1/2 grid h-16 w-36 -translate-1/2 place-items-center rounded-full border-2 border-foreground bg-foreground text-lavender shadow-[4px_4px_0_var(--color-coral)]">
        <Wave live />
      </span>
    </figure>
  );
}
