import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  TimestampError,
  buildTimestampRequest,
  parseTimestampResponse,
  type TimestampRequest,
} from '../src/index.ts';
import { children, generalizedTimeToIso, integer, integerToString, oid, read, TAG, toHex } from '../src/der.ts';

const DIGEST = 'ea6ba365a90f3504bdc1621f55d9f1db4cfe5addf68cfe210c3fd822b27d3708';

const fixture = JSON.parse(
  readFileSync(new URL('./fixture-digicert-reply.json', import.meta.url), 'utf8'),
) as { responseBase64: string; stampedDigest: string; nonce: string; genTime: string };

const reply = Uint8Array.from(atob(fixture.responseBase64), (c) => c.charCodeAt(0));

/** The request that produced the captured reply, reconstructed. */
const asSent = (): TimestampRequest => ({
  der: new Uint8Array(),
  nonce: fixture.nonce,
  digest: fixture.stampedDigest,
});

// ------------------------------------------------------------------- DER

test('DER lengths cross the 128-byte boundary correctly', () => {
  const short = integer(1);
  assert.deepEqual(Array.from(short), [0x02, 0x01, 0x01]);
  // 200 bytes of contents needs the long form: 0x81 0xc8
  const long = read(new Uint8Array([0x04, 0x81, 0xc8, ...new Array(200).fill(0)]));
  assert.equal(long.value.length, 200);
});

test('a positive integer with the top bit set gets a leading zero', () => {
  // 0x80 alone would read as negative.
  assert.deepEqual(Array.from(integer(0x80)), [0x02, 0x02, 0x00, 0x80]);
  assert.deepEqual(Array.from(integer(0x7f)), [0x02, 0x01, 0x7f]);
});

test('the SHA-256 OID encodes to the bytes the RFCs specify', () => {
  assert.equal(toHex(oid('2.16.840.1.101.3.4.2.1')), '0609608648016503040201');
});

test('big integers survive as decimal strings, past 2^53', () => {
  const serial = new Uint8Array([0x0f, 0x32, 0xcb, 0x56, 0x6e, 0xc5, 0x2b, 0x58, 0x64, 0x41, 0xd7, 0x34, 0xe3, 0x7c, 0x32, 0xc2]);
  assert.equal(integerToString(serial), '20202158956753711149921298345218552514');
});

test('indefinite length and truncation are refused, not guessed at', () => {
  assert.throws(() => read(new Uint8Array([0x30, 0x80, 0x00, 0x00])), /indefinite/);
  assert.throws(() => read(new Uint8Array([0x30, 0x10, 0x01])), /past the buffer/);
});

test('GeneralizedTime becomes an ISO instant', () => {
  const g = (s: string) => generalizedTimeToIso(new TextEncoder().encode(s));
  assert.equal(g('20261207071913Z'), '2026-12-07T07:19:13.000Z');
  assert.equal(g('20261207071913.5Z'), '2026-12-07T07:19:13.500Z');
  assert.throws(() => g('2026-12-07 07:19'), TypeError);
});

// --------------------------------------------------------------- request

test('a request is a v1 TimeStampReq over our digest, asking for the cert', () => {
  const req = buildTimestampRequest(DIGEST);
  const parts = children(read(req.der).value);

  assert.equal(integerToString(parts[0].value), '1', 'version v1');

  const imprint = children(parts[1].value);
  const algorithm = children(imprint[0].value);
  assert.equal(toHex(algorithm[0].value), '608648016503040201', 'sha256');
  assert.equal(algorithm[1].tag, TAG.NULL, 'absent parameters, as NULL');
  assert.equal(toHex(imprint[1].value), DIGEST, 'our digest, unaltered');

  assert.equal(integerToString(parts[2].value), req.nonce);
  assert.equal(parts[3].tag, TAG.BOOLEAN);
  assert.deepEqual(Array.from(parts[3].value), [0xff], 'certReq, so the reply is verifiable');
});

test('two requests never share a nonce', () => {
  const nonces = new Set(Array.from({ length: 50 }, () => buildTimestampRequest(DIGEST).nonce));
  assert.equal(nonces.size, 50);
});

test('a request refuses anything that is not a SHA-256 digest', () => {
  assert.throws(() => buildTimestampRequest('abc'), TypeError);
  assert.throws(() => buildTimestampRequest(DIGEST.toUpperCase()), TypeError);
});

// -------------------------------------------------------------- response

test('a real DigiCert reply parses, and the time comes from them', () => {
  const token = parseTimestampResponse(reply, asSent());
  assert.equal(token.genTime, fixture.genTime);
  assert.equal(token.digest, fixture.stampedDigest);
  assert.equal(token.nonce, fixture.nonce, 'the nonce proves it answers our request');
  assert.match(token.serialNumber, /^\d+$/);
  assert.equal(token.responseBase64, fixture.responseBase64, 'stored verbatim, byte for byte');
});

test('a reply about someone else\'s digest is refused', () => {
  assert.throws(
    () => parseTimestampResponse(reply, { ...asSent(), digest: 'f'.repeat(64) }),
    /stamped a different digest/,
  );
});

test('a replayed reply is caught by the nonce', () => {
  assert.throws(
    () => parseTimestampResponse(reply, { ...asSent(), nonce: '1' }),
    /different nonce/,
  );
});

test('a refusal from the authority is an error, not a timestamp', () => {
  // PKIStatus 2 is rejection. SEQUENCE { SEQUENCE { INTEGER 2 } }
  const rejected = new Uint8Array([0x30, 0x05, 0x30, 0x03, 0x02, 0x01, 0x02]);
  assert.throws(() => parseTimestampResponse(rejected, asSent()), TimestampError);
  assert.throws(() => parseTimestampResponse(rejected, asSent()), /PKIStatus 2/);
});

test('granted but empty is an error rather than a silent null', () => {
  const empty = new Uint8Array([0x30, 0x05, 0x30, 0x03, 0x02, 0x01, 0x00]);
  assert.throws(() => parseTimestampResponse(empty, asSent()), /sent no token/);
});

test('garbage is refused without crashing the caller', () => {
  for (const bad of [new Uint8Array([0]), new Uint8Array([0x30, 0x02, 0xff, 0xff]), reply.subarray(0, 40)]) {
    assert.throws(() => parseTimestampResponse(bad, asSent()));
  }
});
