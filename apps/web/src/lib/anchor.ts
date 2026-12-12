// Asking a third party to date the chain.
//
// One token covers the whole chain up to the record it names, because each
// record's hash commits to every record before it. So this does not run per
// entry — it runs when the head has moved and the last anchor is old enough to
// be worth replacing. A TSA is somebody else's service and we are a free app
// for people with cheap data plans; hammering it would be rude and pointless.

import { buildTimestampRequest, parseTimestampResponse, type Anchor, type Sealed } from '@kural/evidence';

/** Don't ask again within this long, however many entries arrive. */
const MIN_GAP_MS = 60 * 60 * 1000;

export interface AnchorResult {
  anchor: Anchor | null;
  /** Why nothing happened, when nothing happened. Shown to nobody, logged. */
  skipped?: 'no-chain' | 'already-anchored' | 'too-soon' | 'offline' | 'failed';
}

/** Whether the head is worth stamping yet. */
export function shouldAnchor(chain: readonly Sealed[], anchors: readonly Anchor[], now: number) {
  const head = chain.at(-1);
  if (!head) return false;
  const last = anchors.at(-1);
  if (!last) return true;
  if (last.hash === head.hash) return false; // nothing new to cover
  return now - Date.parse(last.genTime) >= MIN_GAP_MS;
}

/**
 * Timestamp the current chain head.
 *
 * Returns null on any failure. An anchor is an improvement to a record, never
 * a precondition for having one: a worker with no signal still gets their wage
 * written down, and the chain can be anchored later.
 */
export async function anchorHead(
  chain: readonly Sealed[],
  anchors: readonly Anchor[],
  now: number,
): Promise<AnchorResult> {
  const head = chain.at(-1);
  if (!head) return { anchor: null, skipped: 'no-chain' };
  if (anchors.at(-1)?.hash === head.hash) return { anchor: null, skipped: 'already-anchored' };
  if (!shouldAnchor(chain, anchors, now)) return { anchor: null, skipped: 'too-soon' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { anchor: null, skipped: 'offline' };
  }

  const request = buildTimestampRequest(head.hash);

  try {
    const reply = await fetch('/api/timestamp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: request.der as BodyInit,
    });
    if (!reply.ok) return { anchor: null, skipped: 'failed' };

    const token = parseTimestampResponse(new Uint8Array(await reply.arrayBuffer()), request);

    return {
      anchor: {
        seq: head.seq,
        hash: head.hash,
        genTime: token.genTime,
        serialNumber: token.serialNumber,
        tsa: reply.headers.get('X-Timestamp-Authority') || 'unknown',
        responseBase64: token.responseBase64,
      },
    };
  } catch (e) {
    // A refused, replayed or unparseable reply must not become an anchor.
    console.warn('Not anchored', e);
    return { anchor: null, skipped: 'failed' };
  }
}
