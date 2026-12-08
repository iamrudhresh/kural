// The public half of the key that vouches for phone numbers.
//
// Published so that a maistry attestation is checkable by someone who does not
// trust the app, the worker, or the copy of the record they were handed. This
// is the only root of trust for an attestation; the key stored alongside a
// record is a convenience for offline checking, not an authority.

import { keyIdOf } from '@kural/evidence';
import { ServerKeyMissing, serverKey } from '@/lib/server-key';

export async function GET() {
  try {
    const { publicKey } = await serverKey();
    return Response.json(
      { publicKey, keyId: await keyIdOf(publicKey), algorithm: 'ECDSA P-256, SHA-256' },
      { headers: { 'Cache-Control': 'public, max-age=300' } },
    );
  } catch (e) {
    if (e instanceof ServerKeyMissing) {
      return Response.json({ error: e.message, configured: false }, { status: 503 });
    }
    console.error('[otp/key]', e);
    return Response.json({ error: 'no key' }, { status: 500 });
  }
}
