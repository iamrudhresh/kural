// Scoring for the accuracy harness: how well speech recognition heard the
// sentence, and — what actually matters for a wage record — whether the right
// numbers reached the ledger.
//
// Two numbers are reported side by side because they answer different questions:
//   WER  how many words came out wrong
//   CER  how many characters came out wrong. Fairer to Tamil and Hindi, where one
//        wrong ending on a long agglutinated word is a whole word by WER.
// Neither decides whether the record is correct. Field accuracy does.

/** Lower-case, drop punctuation, collapse spaces. Indic script is left alone. */
function clean(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[.,!?;:"“”'‘’()\[\]{}₹।|\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Edit distance over any sequence, with the three error kinds kept apart. */
function align<T>(ref: T[], hyp: T[]) {
  const n = ref.length;
  const m = hyp.length;
  // d[i][j] = cost, plus the counts that produced it
  type Cell = { cost: number; sub: number; del: number; ins: number };
  const d: Cell[][] = Array.from({ length: n + 1 }, () => Array.from({ length: m + 1 }, () => ({ cost: 0, sub: 0, del: 0, ins: 0 })));
  for (let i = 1; i <= n; i++) d[i][0] = { cost: i, sub: 0, del: i, ins: 0 };
  for (let j = 1; j <= m; j++) d[0][j] = { cost: j, sub: 0, del: 0, ins: j };

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const same = ref[i - 1] === hyp[j - 1];
      const diag = d[i - 1][j - 1];
      const keep: Cell = same
        ? { ...diag }
        : { cost: diag.cost + 1, sub: diag.sub + 1, del: diag.del, ins: diag.ins };
      const drop = d[i - 1][j];
      const deletion: Cell = { cost: drop.cost + 1, sub: drop.sub, del: drop.del + 1, ins: drop.ins };
      const add = d[i][j - 1];
      const insertion: Cell = { cost: add.cost + 1, sub: add.sub, del: add.del, ins: add.ins + 1 };
      d[i][j] = [keep, deletion, insertion].reduce((a, b) => (b.cost < a.cost ? b : a));
    }
  }
  return d[n][m];
}

export interface ErrorRate {
  wer: number;
  words: number;
  substitutions: number;
  deletions: number;
  insertions: number;
}

/** Word error rate: (substitutions + deletions + insertions) / words spoken. */
export function wordErrorRate(reference: string, hypothesis: string): ErrorRate {
  const ref = clean(reference).split(' ').filter(Boolean);
  const hyp = clean(hypothesis).split(' ').filter(Boolean);
  if (!ref.length) {
    return { wer: hyp.length ? 1 : 0, words: 0, substitutions: 0, deletions: 0, insertions: hyp.length };
  }
  const a = align(ref, hyp);
  return {
    wer: (a.sub + a.del + a.ins) / ref.length,
    words: ref.length,
    substitutions: a.sub,
    deletions: a.del,
    insertions: a.ins,
  };
}

/** Character error rate, spaces ignored so tokenisation is not punished. */
export function charErrorRate(reference: string, hypothesis: string): number {
  const ref = [...clean(reference).replace(/\s/g, '')];
  const hyp = [...clean(hypothesis).replace(/\s/g, '')];
  if (!ref.length) return hyp.length ? 1 : 0;
  const a = align(ref, hyp);
  return (a.sub + a.del + a.ins) / ref.length;
}

// ---------- Field accuracy ----------

export type FieldValue = string | number | null | undefined;

export interface FieldCheck {
  name: string;
  expected: FieldValue;
  actual: FieldValue;
  ok: boolean;
}

export interface FieldScore {
  fields: FieldCheck[];
  correct: number;
  total: number;
  /** True only when every field a case asked about came out right. */
  exact: boolean;
}

/**
 * Compares only the fields the case states an expectation for, so a case about
 * an advance is not marked wrong for saying nothing about the rate.
 * A field the parser never produced counts as wrong, never as zero.
 */
export function compareFields(
  expected: Record<string, FieldValue>,
  actual: Record<string, FieldValue>,
): FieldScore {
  const fields: FieldCheck[] = Object.keys(expected).map((name) => {
    const want = expected[name];
    const got = Object.prototype.hasOwnProperty.call(actual, name) ? actual[name] : undefined;
    return { name, expected: want, actual: got, ok: got === want };
  });
  const correct = fields.filter((f) => f.ok).length;
  return { fields, correct, total: fields.length, exact: correct === fields.length };
}

// ---------- Aggregation ----------

export interface CaseResult {
  fields: FieldScore;
  /** Present only when real audio was transcribed. */
  wer?: number;
  cer?: number;
}

export interface Summary {
  cases: number;
  fieldsCorrect: number;
  fieldsTotal: number;
  /** Share of wage fields that reached the ledger correctly. */
  fieldAccuracy: number;
  exactCases: number;
  /** Share of sentences where every field was right. */
  exactAccuracy: number;
  /** How many cases had audio put through speech recognition. */
  scoredAudio: number;
  meanWer: number | null;
  meanCer: number | null;
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function summarise(results: CaseResult[]): Summary {
  const fieldsCorrect = results.reduce((n, r) => n + r.fields.correct, 0);
  const fieldsTotal = results.reduce((n, r) => n + r.fields.total, 0);
  const exactCases = results.filter((r) => r.fields.exact).length;
  const wers = results.map((r) => r.wer).filter((x): x is number => typeof x === 'number');
  const cers = results.map((r) => r.cer).filter((x): x is number => typeof x === 'number');
  return {
    cases: results.length,
    fieldsCorrect,
    fieldsTotal,
    fieldAccuracy: fieldsTotal ? fieldsCorrect / fieldsTotal : 0,
    exactCases,
    exactAccuracy: results.length ? exactCases / results.length : 0,
    scoredAudio: wers.length,
    meanWer: wers.length ? mean(wers) : null,
    meanCer: cers.length ? mean(cers) : null,
  };
}
