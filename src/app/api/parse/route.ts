import { understand } from '@/lib/understand';

const LIMIT = 50 * 1024;

export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > LIMIT) return Response.json({ error: 'Too large' }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    return Response.json({ error: 'Send JSON: {"text": "..."}' }, { status: 400 });
  }
  const object = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  return Response.json(await understand(object), { headers: { 'Cache-Control': 'no-store' } });
}
