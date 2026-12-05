import { buildDemo } from '@/lib/demo';
import { totals } from '@/lib/ledger';

/** The worker's own muster register, drawn from the same data as the app's example. */
export function Register() {
  let n = 0;
  const { job, entries } = buildDemo(Date.UTC(2026, 10, 30, 12), () => `r${n++}`);
  const sum = totals(job, entries);
  const rupees = (v: number) => `₹${v.toLocaleString('en-IN')}`;

  return (
    <figure className="rounded-3xl border-2 border-foreground bg-card p-6 text-foreground shadow-[8px_8px_0_var(--color-lavender)]"
      aria-label={`Example record: ${sum.days} days worked, ${rupees(sum.earned)} earned, ${rupees(sum.received)} received, ${rupees(sum.due)} due`}>
      <figcaption className="flex flex-wrap items-baseline gap-x-3 text-muted-foreground">
        <b className="font-serif text-3xl font-normal text-foreground">{job.maistry}</b> {job.site} site
        <span className="ml-auto font-bold text-foreground">{rupees(job.rate)} a day</span>
      </figcaption>
      <ol className="mt-4 mb-3 grid grid-cols-5 gap-1.5">
        {Array.from({ length: sum.days }, (_, i) => (
          <li key={i} style={{ animationDelay: `${i * 70}ms` }}
            className={`flex h-12 items-center justify-center gap-0.5 rounded-lg border fill-mode-both motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-75 ${i % 5 === 2 ? 'border-foreground bg-lavender' : ''}`}>
            {Array.from({ length: 5 }, (_, b) => (
              <i key={b} className="w-1 rounded-full bg-forest" style={{ height: `${[28, 52, 74, 46, 34][(b + i * 2) % 5]}%` }} />
            ))}
          </li>
        ))}
      </ol>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <i className="size-3 rounded-sm bg-forest" /> day recorded <i className="ml-2 size-3 rounded-sm border border-foreground bg-lavender" /> ₹1,000 advance
      </p>
      <dl className="mt-3 border-t-2 border-foreground">
        <div className="flex justify-between border-b py-2"><dt>Earned, {sum.days} days</dt><dd className="text-xl font-bold">{rupees(sum.earned)}</dd></div>
        <div className="flex justify-between border-b py-2"><dt>Received</dt><dd className="text-xl font-bold">− {rupees(sum.received)}</dd></div>
        <div className="flex items-baseline justify-between pt-2"><dt className="font-bold"><span lang="ta">பாக்கி</span> Due</dt><dd className="font-serif text-5xl">{rupees(sum.due)}</dd></div>
      </dl>
    </figure>
  );
}
