// Sending the code, when there is somewhere to send it from.
//
// MSG91 rather than Twilio: it is Indian, it is what Indian products actually
// use for OTP, and it does not need an international sender registration to
// reach a number in Coimbatore.
//
// With no key configured the code comes back to the caller instead, and the
// screen shows it. That is the same shape as bhashini.ts — written, tested and
// ready for a credential — and it means the flow can be demonstrated end to end
// on a laptop with no account. The route reports which of the two happened, so
// the UI can never imply an SMS was sent when it was not.

import { sendWithRetry } from './retry.ts';

const AUTH_KEY = process.env.MSG91_AUTH_KEY;
const SENDER = process.env.MSG91_SENDER || 'KURALS';
const TEMPLATE = process.env.MSG91_TEMPLATE_ID;

export type Delivery = 'sms' | 'screen';

export const smsConfigured = (): boolean => Boolean(AUTH_KEY && TEMPLATE);

export class SmsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SmsError';
  }
}

/**
 * Sends the code, or reports that there was nowhere to send it.
 *
 * Never returns the code: the caller already has it, and a helper that could
 * hand a secret back on the unconfigured path is one refactor away from doing
 * it on the configured one too.
 */
export async function sendCode(phone: string, code: string): Promise<Delivery> {
  if (!smsConfigured()) return 'screen';

  const reply = await sendWithRetry(
    () =>
      fetch('https://control.msg91.com/api/v5/flow/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authkey: AUTH_KEY as string },
        body: JSON.stringify({
          template_id: TEMPLATE,
          sender: SENDER,
          short_url: '0',
          recipients: [{ mobiles: phone.replace('+', ''), OTP: code }],
        }),
        signal: AbortSignal.timeout(15000),
        cache: 'no-store',
      }),
    'MSG91',
  );

  if (!reply.ok) {
    throw new SmsError(`the SMS gateway answered ${reply.status}`);
  }
  // MSG91 answers 200 with {"type":"error"} for a rejected template or number.
  const body = (await reply.json().catch(() => null)) as { type?: string; message?: string } | null;
  if (body?.type === 'error') {
    throw new SmsError(body.message || 'the SMS gateway rejected the request');
  }
  return 'sms';
}
