import Link from 'next/link';
import { Runner } from '@/features/flow/runner';

export default function FlowHub() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <section className="grid gap-2">
        <p className="text-sm font-semibold text-muted-foreground">Skills · திறன்கள் · the engine behind Today</p>
        <h1 className="max-w-3xl font-serif text-3xl leading-tight font-bold sm:text-4xl">
          Every job is a skill file. The wage witness is the one switched on.
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Say a sentence here and watch each step on the right: which skill was chosen, how the rupees were read by rules (no AI sets money),
          the read-back, your yes, and where it goes. A wage sentence opens <strong>Today</strong>, where it is sealed.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href="/" className="inline-flex items-center rounded-xl bg-primary px-4 py-2.5 font-semibold text-primary-foreground shadow-hard-sm">Record today&apos;s wage · இன்றைய கூலி</Link>
          <Link href="/flow/store" className="inline-flex items-center rounded-xl border-2 border-foreground bg-card px-4 py-2.5 font-semibold">All skills and add-ons</Link>
        </div>
      </section>
      <Runner />
    </div>
  );
}
