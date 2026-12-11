import { catalogue, json, preflight } from '../../../../lib/flow/http.ts';

// Level 1 of loading: skill headers only, plus the connector and channel catalogue.
export function GET() {
  return json(catalogue());
}

export function OPTIONS() {
  return preflight();
}
