// Just enough DER to build an RFC 3161 request and read the reply.
//
// Not a general ASN.1 library. It encodes the five types a TimeStampReq needs
// and walks tag-length-value structures to find the handful of fields we read
// out of the response. Anything it does not understand it refuses, rather than
// guessing — a timestamp we misparsed is worse than one we never had.

export interface Tlv {
  /** The identifier octet, e.g. 0x30 for SEQUENCE, 0x02 for INTEGER. */
  tag: number;
  /** The contents, without the tag or length. */
  value: Uint8Array;
  /** Offset just past this element, for walking a sequence. */
  end: number;
}

export const TAG = {
  BOOLEAN: 0x01,
  INTEGER: 0x02,
  BIT_STRING: 0x03,
  OCTET_STRING: 0x04,
  NULL: 0x05,
  OID: 0x06,
  SEQUENCE: 0x30,
  SET: 0x31,
  GENERALIZED_TIME: 0x18,
} as const;

// ----------------------------------------------------------------- encoding

function length(n: number): number[] {
  if (n < 0x80) return [n];
  const bytes: number[] = [];
  for (let v = n; v > 0; v = Math.floor(v / 256)) bytes.unshift(v % 256);
  return [0x80 | bytes.length, ...bytes];
}

function element(tag: number, contents: ArrayLike<number>): Uint8Array {
  const body = Array.from(contents);
  return new Uint8Array([tag, ...length(body.length), ...body]);
}

export const sequence = (...parts: Uint8Array[]) =>
  element(TAG.SEQUENCE, parts.flatMap((p) => Array.from(p)));

export const octetString = (bytes: ArrayLike<number>) => element(TAG.OCTET_STRING, bytes);

export const boolean = (value: boolean) => element(TAG.BOOLEAN, [value ? 0xff : 0x00]);

export const nullValue = () => new Uint8Array([TAG.NULL, 0x00]);

/** A non-negative integer. A leading zero is added when the top bit is set,
 *  because DER integers are signed and we never mean a negative. */
export function integer(value: number | Uint8Array): Uint8Array {
  let bytes: number[];
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new RangeError(`not a non-negative safe integer: ${value}`);
    }
    bytes = [];
    for (let v = value; v > 0; v = Math.floor(v / 256)) bytes.unshift(v % 256);
    if (bytes.length === 0) bytes = [0];
  } else {
    bytes = Array.from(value);
    while (bytes.length > 1 && bytes[0] === 0x00) bytes.shift();
  }
  if ((bytes[0] & 0x80) !== 0) bytes.unshift(0x00);
  return element(TAG.INTEGER, bytes);
}

/** An OID from its dotted form. */
export function oid(dotted: string): Uint8Array {
  const parts = dotted.split('.').map(Number);
  if (parts.length < 2 || parts.some((n) => !Number.isSafeInteger(n) || n < 0)) {
    throw new TypeError(`not an OID: ${dotted}`);
  }
  const body = [parts[0] * 40 + parts[1]];
  for (const part of parts.slice(2)) {
    const base128: number[] = [part % 128];
    for (let v = Math.floor(part / 128); v > 0; v = Math.floor(v / 128)) {
      base128.unshift((v % 128) | 0x80);
    }
    body.push(...base128);
  }
  return element(TAG.OID, body);
}

/** [n] EXPLICIT — a context tag wrapping one constructed element. */
export const contextConstructed = (n: number, ...parts: Uint8Array[]) =>
  element(0xa0 | n, parts.flatMap((p) => Array.from(p)));

// ----------------------------------------------------------------- decoding

/** Read one element starting at `offset`. */
export function read(bytes: Uint8Array, offset = 0): Tlv {
  if (offset + 2 > bytes.length) throw new RangeError('truncated DER');
  const tag = bytes[offset];
  let cursor = offset + 1;
  let size = bytes[cursor++];

  if (size === 0x80) throw new RangeError('indefinite length is not valid DER');
  if (size > 0x80) {
    const count = size & 0x7f;
    if (count > 4) throw new RangeError('DER length too large to be real');
    size = 0;
    for (let i = 0; i < count; i++) size = size * 256 + bytes[cursor++];
  }

  const end = cursor + size;
  if (end > bytes.length) throw new RangeError('DER element runs past the buffer');
  return { tag, value: bytes.subarray(cursor, end), end };
}

/** Every element directly inside a constructed one. */
export function children(contents: Uint8Array): Tlv[] {
  const out: Tlv[] = [];
  let offset = 0;
  while (offset < contents.length) {
    const tlv = read(contents, offset);
    out.push(tlv);
    offset = tlv.end;
  }
  return out;
}

/** A DER INTEGER as an unsigned decimal string — serials exceed 2^53. */
export function integerToString(value: Uint8Array): string {
  let decimal = '0';
  const double = (s: string) => add(s, s);
  const add = (a: string, b: string) => {
    let carry = 0;
    let out = '';
    for (let i = 0; i < Math.max(a.length, b.length) || carry; i++) {
      const sum =
        carry + Number(a[a.length - 1 - i] ?? 0) + Number(b[b.length - 1 - i] ?? 0);
      out = String(sum % 10) + out;
      carry = sum >= 10 ? 1 : 0;
    }
    return out || '0';
  };
  for (const byte of value) {
    for (let bit = 7; bit >= 0; bit--) {
      decimal = double(decimal);
      if ((byte >> bit) & 1) decimal = add(decimal, '1');
    }
  }
  return decimal.replace(/^0+(?=\d)/, '');
}

/** An ASN.1 GeneralizedTime as an ISO 8601 instant. */
export function generalizedTimeToIso(value: Uint8Array): string {
  const text = new TextDecoder().decode(value);
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.(\d{1,3})\d*)?Z$/.exec(text);
  if (!m) throw new TypeError(`unsupported GeneralizedTime: ${text}`);
  const [, y, mo, d, h, mi, s, frac] = m;
  return `${y}-${mo}-${d}T${h}:${mi}:${s}.${(frac ?? '0').padEnd(3, '0')}Z`;
}

export const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
