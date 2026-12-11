import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { libraryFile, libraryMetas } from '@kural/skills';

export function generateStaticParams() {
  return libraryMetas().map((m) => ({ id: m.id }));
}

export default async function SkillFile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const meta = libraryMetas().find((m) => m.id === id);
  const file = libraryFile(id);
  if (!meta || !file) notFound();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Link href="/flow/store" className="inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Skill Store
      </Link>
      <div>
        <h1 className="font-serif text-4xl">{meta.name}</h1>
        <p className="mt-1 text-muted-foreground">{meta.description}</p>
      </div>
      <div className="grid gap-1 rounded-xl border-2 border-foreground bg-card p-3 text-sm">
        <div><span className="font-semibold">File</span> <code>{file.file}</code></div>
        <div className="break-all"><span className="font-semibold">SHA-256</span> <code>{file.sha256}</code></div>
        <p className="text-muted-foreground">
          The part between the <code>---</code> lines is the header: it is all Flow reads to pick a skill. The rest loads only when this skill is chosen.
          Anyone who can write Markdown can write a skill; its own examples are its tests.
        </p>
      </div>
      <pre className="overflow-x-auto rounded-2xl border-2 border-foreground bg-foreground p-4 text-sm leading-relaxed text-background">
        <code>{file.text}</code>
      </pre>
    </div>
  );
}
