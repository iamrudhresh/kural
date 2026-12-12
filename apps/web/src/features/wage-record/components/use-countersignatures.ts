'use client';

import { useEffect, useState } from 'react';
import type { Job } from '@kural/core';
import type { Sealed } from '@kural/evidence';
import { readCountersignatures, type CountersignRead } from '@/lib/countersign';

/** The job's second-device signatures, verified again on every change. */
export function useCountersignatures(job: Job | undefined, chain: readonly Sealed[] | undefined) {
  const [list, setList] = useState<CountersignRead[]>([]);
  useEffect(() => {
    let live = true;
    void (job ? readCountersignatures(job, chain) : Promise.resolve([])).then((found) => { if (live) setList(found); });
    return () => { live = false; };
  }, [job, chain]);
  return list;
}
