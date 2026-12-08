import { llmConfigured } from '@/lib/llm';
import { attestationConfigured } from '@/lib/server-key';
import { smsConfigured } from '@/lib/sms';
import { chooseEngine } from '@/lib/stt';

// Read the environment on each request, not once at build time.
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({
    ai: llmConfigured(),
    stt: chooseEngine(),
    // So a missing key is visible before a demo, not during one.
    attestation: attestationConfigured(),
    sms: smsConfigured(),
    version: '0.2.0',
  });
}
