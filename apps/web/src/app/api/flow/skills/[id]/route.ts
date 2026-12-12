import { json, preflight, skillDetail } from '../../../../../lib/flow/http.ts';

// Level 2 of loading: one skill's body, fetched only once it has been chosen.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = skillDetail(id);
  return detail ? json(detail) : json({ error: `No skill "${id}"` }, 404);
}

export function OPTIONS() {
  return preflight();
}
