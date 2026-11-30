import { llmConfigured } from '@/lib/llm';

// Read the environment on each request, not once at build time.
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ ai: llmConfigured(), version: '0.2.0' });
}
