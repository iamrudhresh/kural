// Send the maistry a code, and hand back a challenge that carries itself.
//
// Nothing is stored. The reply contains no code unless there is no SMS gateway
// configured, in which case it says so plainly and the screen shows the code —
// a demo path, not a fallback that could be mistaken for a sent message.

import {
  OtpError,
  buildChallenge,
  checkBind,
  generateCode,
  normalisePhone,
} from '@/lib/otp';
import { SmsError, sendCode, smsConfigured } from '@/lib/sms';
import { ServerKeyMissing, attestationConfigured, otpSecret } from '@/lib/server-key';

export async function POST(request: Request) {
  let body: { phone?: unknown; bind?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: 'expected JSON' }, { status: 400 });
  }

  try {
    const secret = otpSecret();
    const phone = normalisePhone(String(body.phone ?? ''));
    const bind = checkBind(body.bind);
    const code = generateCode();
    const delivery = await sendCode(phone, code);
    const challenge = buildChallenge(secret, phone, bind, code, Date.now(), delivery);

    return Response.json(
      {
        challenge,
        delivery,
        // Only ever present when there was no gateway to send it through.
        code: delivery === 'screen' ? code : undefined,
        expiresAt: challenge.exp,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    if (e instanceof ServerKeyMissing) {
      // Configuration, not the caller's fault, and not a secret.
      return Response.json({ error: e.message, configured: false }, { status: 503 });
    }
    if (e instanceof OtpError) {
      return Response.json({ error: e.message, reason: e.reason }, { status: 400 });
    }
    if (e instanceof SmsError) {
      return Response.json({ error: e.message }, { status: 502 });
    }
    // Anything else could carry a credential or a stack trace. Log, do not send.
    console.error('[otp/start]', e);
    return Response.json({ error: 'could not send the code' }, { status: 500 });
  }
}

export function GET() {
  return Response.json({ sms: smsConfigured(), attestation: attestationConfigured() });
}
