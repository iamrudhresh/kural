'use client';

import { useMemo } from 'react';
import { describeProfile, libraryMetas, loadLibrarySkill, readBack, validGstin } from '@kural/skills';
import type { Lang, Profile } from '@kural/skills';
import { Input } from '@/components/ui/input';
import { usePlatform } from '@/features/flow/use-platform';
import { cn } from '@/lib/utils';

const SAMPLE = { day: 'full', advance: 200 };

function Choice<T extends string | boolean>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { v: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{label}</legend>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={String(o.v)}
            type="button"
            aria-pressed={value === o.v}
            onClick={() => onChange(o.v)}
            className={cn('rounded-xl border-2 border-foreground px-3 py-1.5 text-sm font-semibold', value === o.v ? 'bg-foreground text-background' : 'bg-card hover:bg-lavender')}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export default function Instructions() {
  const [state, platform] = usePlatform();
  const p = state.data.profile;
  const set = (patch: Partial<Profile>) => platform?.setProfile(patch);
  // The wage skill's body is loaded here on purpose: the preview has to use the real template.
  const preview = useMemo(() => (libraryMetas().some((m) => m.id === 'wage-witness') ? readBack(loadLibrarySkill('wage-witness'), SAMPLE, p).text : ''), [p]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
      <section className="grid content-start gap-5">
        <div>
          <h1 className="font-serif text-4xl">Instructions</h1>
          <p className="mt-1 text-muted-foreground">
            Like custom instructions in a chat app, but for how the read-back speaks to you. Every skill follows them. Kept on this phone.
          </p>
        </div>
        <Choice<Lang>
          label="Read back in · திருப்பிச் சொல்லும் மொழி"
          value={p.readbackLang}
          options={[{ v: 'ta', label: 'தமிழ்' }, { v: 'hi', label: 'हिंदी' }, { v: 'en', label: 'English' }]}
          onChange={(v) => set({ readbackLang: v })}
        />
        <Choice<boolean>
          label="Mix English words in, the way you talk"
          value={p.codeMix}
          options={[{ v: true, label: 'Mixed (Tanglish / Hinglish)' }, { v: false, label: 'Pure' }]}
          onChange={(v) => set({ codeMix: v })}
        />
        <Choice<Profile['honorific']>
          label="Speak to me"
          value={p.honorific}
          options={[{ v: 'respect', label: 'With respect (neenga / aap)' }, { v: 'friendly', label: 'Friendly (nee / tum)' }]}
          onChange={(v) => set({ honorific: v })}
        />
        <Choice<Profile['length']>
          label="Read-back length"
          value={p.length}
          options={[{ v: 'full', label: 'Everything' }, { v: 'short', label: 'Just name and money' }]}
          onChange={(v) => set({ length: v })}
        />
        <label className="grid gap-1 text-sm font-semibold">
          Call me
          <Input value={p.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} placeholder="Anbu" className="h-10 text-base" />
        </label>
        <details className="rounded-xl border-2 border-foreground bg-card p-3">
          <summary className="cursor-pointer text-sm font-semibold">Shop add-ons (optional): shop name and GSTIN for bills</summary>
          <div className="mt-3 grid gap-4">
        <label className="grid gap-1 text-sm font-semibold">
          My shop (goes on bills and reminders)
          <Input value={p.business} maxLength={60} onChange={(e) => set({ business: e.target.value })} placeholder="Anbu Stores, Madurai" className="h-10 text-base" />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          My GSTIN (printed on GST invoices)
          <Input
            value={p.gstin ?? ''}
            maxLength={15}
            onChange={(e) => set({ gstin: e.target.value.toUpperCase().replace(/\s/g, '') })}
            placeholder="15 characters, starts with your state code"
            aria-invalid={!!p.gstin && !validGstin(p.gstin)}
            aria-describedby="gstin-note"
            className="h-10 font-mono text-base"
          />
          <span id="gstin-note" className={cn('text-xs font-normal', p.gstin && !validGstin(p.gstin) ? 'text-destructive' : 'text-muted-foreground')}>
            {!p.gstin
              ? 'Optional. Without it, GST bills say they are not tax invoices.'
              : validGstin(p.gstin)
                ? 'Check character matches. It will be printed on invoices.'
                : 'This does not pass the GSTIN check character, so it will not be printed. Check each letter.'}
          </span>
        </label>
          </div>
        </details>
        <label className="grid gap-1 text-sm font-semibold">
          Names I say often, spelled the way I want them
          <Input
            value={p.names.join(', ')}
            onChange={(e) => set({ names: e.target.value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 200) })}
            placeholder="Murugan, Selvi, Lakshmi"
            className="h-10 text-base"
          />
        </label>
      </section>

      <aside className="grid content-start gap-3 lg:sticky lg:top-24">
        <div className="rounded-2xl border-2 border-foreground bg-lavender p-5 shadow-hard">
          <div className="text-xs font-semibold text-muted-foreground">You say: “innaikku full day, 200 advance”</div>
          <div className="mt-1 text-xs font-semibold text-muted-foreground">Kural reads back:</div>
          <p className="mt-2 font-heading text-2xl leading-snug font-bold" aria-live="polite">{preview}</p>
        </div>
        <p className="text-sm text-muted-foreground">{describeProfile(p)}</p>
        <p className="text-xs text-muted-foreground">
          These change the words you hear back: language, respect and length.
        </p>
      </aside>
    </div>
  );
}
