// Accuracy harness for Kural Saatchi.
//
//   npm run accuracy              score the parser on reference sentences
//   npm run accuracy -- --audio   also put eval/recordings/<id>.wav through Bhashini
//   npm run accuracy -- --json    machine-readable output
//
// Two very different numbers come out of this, and the difference matters:
//   field accuracy  did the right rupees and days reach the ledger
//   WER / CER       how well speech recognition heard the words (audio runs only)
// A text-only run says NOTHING about speech recognition. The report says so.

import { readdirSync, readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { chooseEngine, sttAvailable, transcribe } from '../src/lib/stt.ts';
import { type CaseResult, charErrorRate, compareFields, summarise, wordErrorRate } from '../src/lib/accuracy.ts';
import { parse } from '../src/lib/parser.ts';
import type { FieldValue } from '../src/lib/accuracy.ts';

interface Case {
  id: string;
  lang: string;
  text: string;
  expect: Record<string, FieldValue>;
  note?: string;
}

const HERE = import.meta.dirname;
const RECORDINGS = join(HERE, 'recordings');

const args = process.argv.slice(2);
const useAudio = args.includes('--audio');
const asJson = args.includes('--json');

/** --mode codemix, --engine sarvam */
function flag(name: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}
const mode = flag('mode');
const engineAsked = flag('engine');
if (engineAsked) process.env.STT_ENGINE = engineAsked;

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const show = (v: FieldValue) => (v === undefined ? '(missing)' : v === null ? 'null' : String(v));

/** eval/recordings/ta-01.wav -> { 'ta-01': '/full/path.wav' } */
function findRecordings(): Record<string, string> {
  const out: Record<string, string> = {};
  let names: string[] = [];
  try {
    names = readdirSync(RECORDINGS);
  } catch {
    return out;
  }
  for (const name of names) {
    const ext = extname(name).toLowerCase();
    if (!['.wav', '.flac', '.mp3'].includes(ext)) continue;
    out[basename(name, ext)] = join(RECORDINGS, name);
  }
  return out;
}

async function main() {
  const file = JSON.parse(readFileSync(join(HERE, 'testset.json'), 'utf8')) as { cases: Case[] };
  const cases = file.cases;
  const recordings = useAudio ? findRecordings() : {};

  if (useAudio && !sttAvailable()) {
    console.error('--audio needs a speech-to-text engine configured.');
    console.error('Quickest: sign up at https://sarvam.ai and put SARVAM_API_KEY in .env.local');
    console.error('See .env.example for every option.');
    process.exit(2);
  }
  const engine = useAudio ? chooseEngine() : null;

  const results: CaseResult[] = [];
  const rows: Array<{ c: Case; r: CaseResult; heard?: string; error?: string }> = [];

  for (const c of cases) {
    let heard: string | undefined;
    let error: string | undefined;
    const audioPath = recordings[c.id];

    if (engine && audioPath) {
      try {
        const audio = readFileSync(audioPath).toString('base64');
        const ext = extname(audioPath).slice(1).toLowerCase();
        heard = (await transcribe({ audioBase64: audio, lang: c.lang, audioFormat: ext, mode })).text;
      } catch (err) {
        error = (err as Error).message;
      }
    }

    // Parse what was actually heard when there is audio; otherwise the reference.
    const spoken = heard ?? c.text;
    const parsed = parse(spoken) as unknown as Record<string, FieldValue>;
    const result: CaseResult = { fields: compareFields(c.expect, parsed) };
    if (heard !== undefined) {
      result.wer = wordErrorRate(c.text, heard).wer;
      result.cer = charErrorRate(c.text, heard);
    }
    results.push(result);
    rows.push({ c, r: result, heard, error });
  }

  const s = summarise(results);
  const input = s.scoredAudio > 0
    ? `audio through ${engine}${mode ? ` (mode: ${mode})` : ''}`
    : 'reference text (parser only)';

  if (asJson) {
    console.log(JSON.stringify({
      input,
      engine,
      mode: mode || null,
      measuredSpeechRecognition: s.scoredAudio > 0,
      summary: s,
      cases: rows.map(({ c, r, heard, error }) => ({
        id: c.id, lang: c.lang, said: c.text, heard, error,
        wer: r.wer, cer: r.cer,
        fields: r.fields.fields, exact: r.fields.exact,
      })),
    }, null, 2));
    return;
  }

  const byLang = cases.reduce<Record<string, number>>((a, c) => ({ ...a, [c.lang]: (a[c.lang] || 0) + 1 }), {});

  console.log('\nKural Saatchi — accuracy report');
  console.log('='.repeat(64));
  console.log(`Run on      ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`);
  console.log(`Input       ${input}`);
  console.log(`Cases       ${s.cases}  (${Object.entries(byLang).map(([l, n]) => `${l} ${n}`).join(', ')})`);
  console.log('');
  console.log(`Wage fields correct       ${String(s.fieldsCorrect).padStart(4)} / ${s.fieldsTotal}   ${pct(s.fieldAccuracy)}`);
  console.log(`Sentences fully correct   ${String(s.exactCases).padStart(4)} / ${s.cases}   ${pct(s.exactAccuracy)}`);

  if (s.scoredAudio > 0) {
    console.log('');
    console.log(`Speech recognition scored on ${s.scoredAudio} recording(s) via ${engine}`);
    console.log(`  word error rate         ${pct(s.meanWer!)}`);
    console.log(`  character error rate    ${pct(s.meanCer!)}`);
  } else {
    console.log('');
    console.log('Speech recognition: NOT MEASURED.');
    console.log('  This run used the reference sentences, so it scores the parser only.');
    console.log('  Record eval/recordings/<case-id>.wav and run with --audio to measure it.');
  }

  const bad = rows.filter((r) => !r.r.fields.exact || r.error);
  if (bad.length) {
    console.log('\nCases needing attention');
    console.log('-'.repeat(64));
    for (const { c, r, heard, error } of bad) {
      console.log(`${c.id}  [${c.lang}]  ${c.note ? c.note : ''}`);
      console.log(`  said   ${c.text}`);
      if (heard !== undefined) console.log(`  heard  ${heard}`);
      if (error) console.log(`  ERROR  ${error}`);
      for (const f of r.fields.fields.filter((f) => !f.ok)) {
        console.log(`  ${f.name.padEnd(16)} expected ${show(f.expected)}, got ${show(f.actual)}`);
      }
      console.log('');
    }
  } else {
    console.log('\nEvery case passed.');
  }

  const missing = useAudio ? cases.filter((c) => !recordings[c.id]).length : 0;
  if (useAudio && missing) console.log(`${missing} case(s) had no recording and were scored on reference text.`);

  console.log('='.repeat(64));
  process.exitCode = bad.length ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
