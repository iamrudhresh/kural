// One record, one byte sequence.
//
// A digest is only meaningful if everyone who checks it encodes the record the
// same way. JSON.stringify does not promise key order, so two machines can
// serialise the same object into different bytes and compute different hashes
// from identical data. This module fixes the encoding: keys sorted, undefined
// dropped, no incidental whitespace.
//
// This is NOT RFC 8785 (JCS). It is a deliberately small subset: we accept only
// the shapes a wage record actually contains, and throw on anything else rather
// than guess. A value we cannot encode identically twice is a value we must not
// sign.

export type Canonical =
  | string
  | number
  | boolean
  | null
  | Canonical[]
  | { [key: string]: Canonical | undefined };

/** The fields of a record that the digest covers, in a fixed order. */
export function canonicalise(value: Canonical): string {
  if (value === null) return 'null';

  if (typeof value === 'boolean') return value ? 'true' : 'false';

  if (typeof value === 'number') {
    // NaN and Infinity have no JSON form, and a non-integer rupee amount is a
    // bug upstream rather than something to round here.
    if (!Number.isFinite(value)) {
      throw new TypeError(`cannot canonicalise a non-finite number: ${value}`);
    }
    return JSON.stringify(value);
  }

  if (typeof value === 'string') return JSON.stringify(value);

  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalise(v as Canonical)).join(',')}]`;
  }

  if (typeof value === 'object') {
    const entries = Object.keys(value)
      .sort()
      .filter((k) => value[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalise(value[k] as Canonical)}`);
    return `{${entries.join(',')}}`;
  }

  throw new TypeError(`cannot canonicalise ${typeof value}`);
}
