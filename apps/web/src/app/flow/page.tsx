import { Runner } from '@/features/flow/runner';

export default function FlowHub() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <section className="grid gap-2">
        <p className="text-sm font-semibold text-muted-foreground">Wispr Flow turns your voice into words. This turns the words into work.</p>
        <h1 className="max-w-3xl font-serif text-4xl leading-tight sm:text-5xl">
          Speak once. The khata, the bill and the form fill themselves.
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          A kirana owner says one sentence in Tamil, Hindi or English. A skill picks it up, reads it back in the owner&apos;s own way of
          speaking, and writes it to the right book only after a yes. Money is read by rules, never guessed by a model.
        </p>
      </section>
      <Runner />
    </div>
  );
}
