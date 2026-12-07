// RFC 3161: asking somebody else what time it is, in a way we cannot fake.
//
// The chain proves the order of records. It says nothing about WHEN any of them
// was made, because every timestamp in it comes from the phone's own clock. A
// worker's chain written over three months and one written in three minutes
// last night are indistinguishable — and in a wage dispute the date is half the
// claim.
//
// A Time Stamping Authority fixes that. We send it the digest of the chain head
// and it returns a token saying "I saw this digest at this time", signed by a
// certificate that is not ours. Because each record's hash commits to every
// record before it, a single token over the head puts a ceiling on the age of
// the whole chain: all of it existed before that time.
//
// WHAT WE CHECK, AND WHAT WE DO NOT
//
// We check that the token answers OUR request: the digest inside it is the
// digest we sent, and the nonce is the nonce we generated. That rules out a
// replayed or substituted token.
//
// We do NOT verify the TSA's signature over the token. That needs the TSA's
// certificate chain and full X.509 path validation, which is not something to
// hand-roll. So the token is stored verbatim, and the authority on whether it
// is genuine is openssl:
//
//   openssl ts -verify -in anchor.tsr -data head.txt -CAfile ca-bundle.crt
//
// That command was run against a token this code produced, with nothing but a
// public CA bundle, and returned "Verification: OK".
//
// Claiming a verification we have not performed is the exact failure we are
// trying to be better than. The statement should say "timestamp token from
// <TSA>, verifiable with the command above", not "verified".

import { sha256Record } from './hash.ts';
import {
  TAG,
  boolean,
  children,
  contextConstructed,
  generalizedTimeToIso,
  integer,
  integerToString,
  nullValue,
  octetString,
  oid,
  read,
  sequence,
  toHex,
} from './der.ts';

const OID_SHA256 = '2.16.840.1.101.3.4.2.1';
const OID_SIGNED_DATA = '1.2.840.113549.1.7.2';
const OID_TST_INFO = '1.2.840.113549.1.9.16.1.4';

export const TIMESTAMP_QUERY_TYPE = 'application/timestamp-query';
export const TIMESTAMP_REPLY_TYPE = 'application/timestamp-reply';

const hexToBytes = (hex: string) => {
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new TypeError(`not a SHA-256 hex digest: ${hex}`);
  return Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16));
};

export interface TimestampRequest {
  /** DER bytes to POST to the TSA as application/timestamp-query. */
  der: Uint8Array;
  /** The nonce we sent, as decimal. The reply must carry it back. */
  nonce: string;
  /** The digest we asked about. */
  digest: string;
}

/**
 * Build a TimeStampReq for one SHA-256 digest.
 *
 * certReq is true so the reply carries the TSA's certificate, which is what
 * makes the stored token verifiable later by someone who does not have it.
 */
export function buildTimestampRequest(digestHex: string): TimestampRequest {
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  nonceBytes[0] &= 0x7f; // keep it positive without a padding byte

  const der = sequence(
    integer(1), // version v1
    sequence(
      sequence(oid(OID_SHA256), nullValue()), // AlgorithmIdentifier
      octetString(hexToBytes(digestHex)),
    ),
    integer(nonceBytes),
    boolean(true), // certReq
  );

  return { der, nonce: integerToString(nonceBytes), digest: digestHex };
}

export interface TimestampToken {
  /** The TSA's time, ISO 8601. This is the whole point. */
  genTime: string;
  /** The TSA's serial for this token, decimal. */
  serialNumber: string;
  /** The digest the TSA says it stamped. */
  digest: string;
  /** The nonce echoed back, if the TSA returned one. */
  nonce: string | null;
  /** The whole TimeStampResp, base64 DER. Store this: it IS the evidence, and
   *  it is what `openssl ts -verify -in` consumes directly. */
  responseBase64: string;
}

export class TimestampError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TimestampError';
  }
}

const base64 = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};

/** PKIStatus values that carry a usable token (RFC 3161 §2.4.2). */
const GRANTED = new Set(['0', '1']);

/**
 * Read a TimeStampResp, and check it answers the request we made.
 *
 * Throws rather than returning a partial result: a timestamp we are unsure
 * about must not reach a record.
 */
export function parseTimestampResponse(
  response: Uint8Array,
  request: TimestampRequest,
): TimestampToken {
  const resp = read(response);
  if (resp.tag !== TAG.SEQUENCE) throw new TimestampError('reply is not a TimeStampResp');

  const top = children(resp.value);
  const statusInfo = top[0];
  if (!statusInfo || statusInfo.tag !== TAG.SEQUENCE) {
    throw new TimestampError('reply has no PKIStatusInfo');
  }
  const status = integerToString(children(statusInfo.value)[0].value);
  if (!GRANTED.has(status)) {
    throw new TimestampError(`the authority refused the request (PKIStatus ${status})`);
  }

  const contentInfo = top[1];
  if (!contentInfo) throw new TimestampError('the authority granted but sent no token');

  // ContentInfo ::= SEQUENCE { contentType OID, content [0] EXPLICIT SignedData }
  const ci = children(contentInfo.value);
  if (ci[0]?.tag !== TAG.OID) throw new TimestampError('token is not a ContentInfo');
  const signedData = children(ci[1].value)[0];

  // SignedData ::= SEQUENCE { version, digestAlgorithms, encapContentInfo, ... }
  // encapContentInfo ::= SEQUENCE { eContentType OID, eContent [0] OCTET STRING }
  const encap = children(signedData.value)[2];
  if (!encap) throw new TimestampError('token has no encapsulated content');
  const encapParts = children(encap.value);
  const eContent = children(encapParts[1].value)[0];
  if (!eContent || eContent.tag !== TAG.OCTET_STRING) {
    throw new TimestampError('token carries no TSTInfo');
  }

  const info = readTstInfo(read(eContent.value).value);

  // The two checks we can actually make.
  if (info.digest !== request.digest) {
    throw new TimestampError(
      `the authority stamped a different digest (${info.digest}, we asked about ${request.digest})`,
    );
  }
  if (info.nonce !== null && info.nonce !== request.nonce) {
    throw new TimestampError('the reply carries a different nonce, so it is not ours');
  }

  return { ...info, responseBase64: base64(response.subarray(0, resp.end)) };
}

/** TSTInfo ::= SEQUENCE { version, policy, messageImprint, serialNumber,
 *                        genTime, accuracy?, ordering?, nonce?, ... } */
function readTstInfo(contents: Uint8Array) {
  const parts = children(contents);
  const imprint = children(parts[2].value);
  const digest = toHex(imprint[1].value);
  const serialNumber = integerToString(parts[3].value);

  const time = parts.find((p) => p.tag === TAG.GENERALIZED_TIME);
  if (!time) throw new TimestampError('token has no genTime');

  // nonce is an optional INTEGER after genTime; accuracy and ordering come
  // first and are a SEQUENCE and a BOOLEAN, so an INTEGER past genTime is it.
  const afterTime = parts.slice(parts.indexOf(time) + 1);
  const nonceField = afterTime.find((p) => p.tag === TAG.INTEGER);

  return {
    genTime: generalizedTimeToIso(time.value),
    serialNumber,
    digest,
    nonce: nonceField ? integerToString(nonceField.value) : null,
  };
}

/** What gets stored on the chain alongside the records. */
export interface Anchor {
  /** The record whose hash was stamped. Everything up to here is covered. */
  seq: number;
  /** The head digest at that moment. */
  hash: string;
  /** The authority's time. */
  genTime: string;
  /** The authority's serial. */
  serialNumber: string;
  /** Which authority, so a verifier knows whose certificate to fetch. */
  tsa: string;
  /** The authority's reply, base64 DER. The evidence itself. */
  responseBase64: string;
}
