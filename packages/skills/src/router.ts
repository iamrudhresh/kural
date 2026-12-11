// Choosing a skill. Only the frontmatter is consulted, so this stays cheap with
// any number of installed skills. Bodies are loaded after the choice.

import { normalise } from '@kural/core';
import { cueMatches, prepare } from './extract.ts';
import type { SkillMeta } from './types.ts';

export interface RouteContext {
  /** The page or app the user is in, when the channel knows it. */
  url?: string;
  /** The open form has fields the 'page' engine can fill. */
  pageFields?: number;
  /** A skill the user picked by hand; always wins. */
  pinned?: string;
}

export interface Candidate {
  meta: SkillMeta;
  score: number;
  reasons: string[];
}

export interface Route {
  /** The chosen skill, or null when nothing matched or two skills tie. */
  chosen: Candidate | null;
  /** All candidates that scored, best first. Shown when we must ask. */
  candidates: Candidate[];
  ambiguous: boolean;
}

export function globMatches(url: string, glob: string): boolean {
  const re = new RegExp(`^${glob.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\/]/g, '\\$&')).join('.*')}$`, 'i');
  const bare = url.replace(/^https?:\/\//i, '');
  return re.test(url) || re.test(bare);
}

// Raw words, not number tokens: "அரை நாள்" must stay two words here, even though
// the number parser reads அரை as 0.5.
function words(text: string): string[] {
  return normalise(prepare(text)).split(' ').filter(Boolean);
}

function phraseHit(ws: string[], phrase: string): boolean {
  const parts = phrase.toLowerCase().split(/\s+/).filter(Boolean);
  if (!parts.length) return false;
  for (let i = 0; i + parts.length <= ws.length; i++) {
    if (parts.every((p, k) => cueMatches(ws[i + k], p))) return true;
  }
  return false;
}

export function route(text: string, installed: SkillMeta[], context: RouteContext = {}): Route {
  if (context.pinned) {
    const meta = installed.find((m) => m.id === context.pinned);
    if (meta) {
      const c = { meta, score: 100, reasons: ['you chose this skill'] };
      return { chosen: c, candidates: [c], ambiguous: false };
    }
  }
  const ws = words(text);
  const scored: Candidate[] = installed.map((meta) => {
    let score = 0;
    const reasons: string[] = [];
    if (context.url && meta.triggers.urls.some((g) => globMatches(context.url as string, g))) {
      score += 10;
      reasons.push('this page is one it knows');
    }
    const hits = meta.triggers.phrases.filter((p) => phraseHit(ws, p));
    for (const h of hits) score += h.includes(' ') ? 3 : 2;
    // Strong words name the task itself ("bill", "khata"); they break ties between
    // skills that share ordinary words like "udhaar".
    const strong = meta.triggers.strong.filter((p) => phraseHit(ws, p));
    score += strong.length * 3;
    hits.push(...strong.filter((s) => !hits.includes(s)));
    if (hits.length) reasons.push(`heard ${hits.slice(0, 3).map((h) => `"${h}"`).join(', ')}`);
    if (meta.engine === 'page' && context.pageFields && score === 0) {
      score = 1;
      reasons.push(`fills the ${context.pageFields} fields of the open form`);
    }
    return { meta, score, reasons };
  });
  const candidates = scored.filter((c) => c.score > 0).sort((a, b) => b.score - a.score);
  if (!candidates.length) return { chosen: null, candidates, ambiguous: false };
  const ambiguous = candidates.length > 1 && candidates[0].score === candidates[1].score;
  return { chosen: ambiguous ? null : candidates[0], candidates, ambiguous };
}
