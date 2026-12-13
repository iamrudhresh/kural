import Link from 'next/link';
import { Runner } from '@/features/flow/runner';

export default function FlowHub() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <section className="grid gap-2">
        <p className="text-sm font-semibold text-muted-foreground">Kural Saatchi · குரல் சாட்சி · Small business track</p>
        <h1 className="max-w-3xl font-serif text-4xl leading-tight font-bold sm:text-5xl">
          A day&apos;s wage, said once, kept as proof by the worker.
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Since 21 Nov 2025 the Code on Wages promises every worker a wage slip and three years to claim unpaid wages.
          A daily-wage worker gets neither. Say the day in Tamil or Hindi: it is spoken back, saved only after <strong>ஆமா · हाँ · yes</strong>,
          and sealed on the worker&apos;s own phone so nobody can rewrite it, not even us.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href="/" className="inline-flex items-center rounded-xl bg-primary px-4 py-2.5 font-semibold text-primary-foreground shadow-hard-sm">Record today&apos;s wage · இன்றைய கூலி</Link>
          <Link href="/verify" className="inline-flex items-center rounded-xl border-2 border-foreground bg-card px-4 py-2.5 font-semibold">Check a sealed record</Link>
        </div>
        <p className="max-w-2xl pt-2 text-sm text-muted-foreground">
          Below: the same voice engine as skills. The wage skill leads; shop khata and bills are optional extras for the employer.
        </p>
      </section>
      <Runner />
    </div>
  );
}
