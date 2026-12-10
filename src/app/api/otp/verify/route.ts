// Check the code, and say so in something anyone can verify afterwards.
//
// The reply is the whole point: a statement, signed by this deployment's key,
// that the holder of a number entered the code we sent, for one specific set
// of job terms. The phone seals that statement into the worker's chain. It
// cannot be lifted onto a different job, because the terms digest is inside
// what was signed.

import { signAttestation, type PhoneAttestation } from '@kural/evidence';
import { OtpError, checkChallenge } from '@/lib/otp';
import { ServerKeyMissing, otpSecret, serverKey } from '@/lib/server-key';

export async function POST(request: Request) {
  let body: { challenge?: unknown; code?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: 'expected JSON' }, { status: 400 });
  }

  try {
    const secret = otpSecret();
    const { privateKey, publicKey } = await serverKey();
    const challenge = checkChallenge(secret, body.challenge, String(body.code ?? ''), Date.now());

    const attestation: PhoneAttestation = {
      v: 1,
      phone: challenge.phone,
      bind: challenge.bind,
      delivery: challenge.delivery,
      verifiedAt: new Date().toISOString(),
    };
    const signed = await signAttestation(attestation, privateKey, publicKey);

    // The public key travels with the attestation so the record can be checked
    // offline, on a phone with no signal. It is not the root of trust: that is
    // the key published at /api/otp/key, which is what a sceptic should use.
    return Response.json(
      { ...signed, publicKey },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    if (e instanceof ServerKeyMissing) {
      return Response.json({ error: e.message, configured: false }, { status: 503 });
    }
    if (e instanceof OtpError) {
      const status = e.reason === 'expired' ? 410 : 400;
      return Response.json({ error: e.message, reason: e.reason }, { status });
    }
    console.error('[otp/verify]', e);
    return Response.json({ error: 'could not check the code' }, { status: 500 });
  }
}
