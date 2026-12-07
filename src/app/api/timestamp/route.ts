// The one thing the phone cannot do for itself.
//
// A Time Stamping Authority speaks RFC 3161 over plain HTTP POST and sends no
// CORS headers, so a browser cannot reach one. This route forwards the bytes
// and nothing else: the request arrives already built and signed-for by the
// phone, we do not read it, and we do not touch the reply. That matters — if
// this server could alter the request it could choose which digest gets
// stamped, which is the property the anchor exists to remove.

import { TIMESTAMP_QUERY_TYPE, TIMESTAMP_REPLY_TYPE } from '@kural/evidence';

/** Where to ask. Configurable because a TSA's terms are a deployment decision. */
const TSA_URL = process.env.TIMESTAMP_TSA_URL || 'http://timestamp.digicert.com';

/** An RFC 3161 request for one SHA-256 digest is 77 bytes. This is generous. */
const MAX_REQUEST_BYTES = 1024;

export async function POST(request: Request) {
  const body = new Uint8Array(await request.arrayBuffer());

  if (body.length === 0 || body.length > MAX_REQUEST_BYTES) {
    return Response.json({ error: 'not a timestamp request' }, { status: 400 });
  }
  // A TimeStampReq is a DER SEQUENCE. Refuse anything else rather than
  // becoming an open proxy for arbitrary bytes.
  if (body[0] !== 0x30) {
    return Response.json({ error: 'not a timestamp request' }, { status: 400 });
  }

  try {
    const reply = await fetch(TSA_URL, {
      method: 'POST',
      headers: { 'Content-Type': TIMESTAMP_QUERY_TYPE },
      body,
      signal: AbortSignal.timeout(15000),
      cache: 'no-store',
    });

    if (!reply.ok) {
      return Response.json(
        { error: `the authority answered ${reply.status}`, tsa: TSA_URL },
        { status: 502 },
      );
    }

    return new Response(await reply.arrayBuffer(), {
      status: 200,
      headers: {
        'Content-Type': TIMESTAMP_REPLY_TYPE,
        'Cache-Control': 'no-store',
        // So a stored anchor records whose certificate verifies it.
        'X-Timestamp-Authority': TSA_URL,
      },
    });
  } catch (e) {
    const reason = e instanceof Error && e.name === 'TimeoutError' ? 'timed out' : 'unreachable';
    return Response.json({ error: `the authority was ${reason}`, tsa: TSA_URL }, { status: 504 });
  }
}

/** Which authority this deployment uses, so the app can record it. */
export function GET() {
  return Response.json({ tsa: TSA_URL });
}
