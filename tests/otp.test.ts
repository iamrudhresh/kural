import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CODE_TTL_MS,
  OtpError,
  buildChallenge,
  checkBind,
  checkChallenge,
  generateCode,
  normalisePhone,
} from '../src/lib/otp.ts';

const SECRET = 'x'.repeat(48);
const BIND = 'a'.repeat(64);
const NOW = 1_765_000_000_000;

const reasonOf = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return e instanceof OtpError ? e.reason : `threw ${String(e)}`;
  }
  return 'did not throw';
};

test('Indian mobile numbers normalise to E.164 however they are typed', () => {
  for (const input of ['9876543210', '+919876543210', '919876543210', '09876543210', '98765 43210', '+91 98765-43210']) {
    assert.equal(normalisePhone(input), '+919876543210', `failed on ${input}`);
  }
});

test('anything that is not an Indian mobile is refused rather than sealed', () => {
  // A number nobody can trace is worse than no number at all.
  for (const input of ['', '12345', '1234567890', '5876543210', '98765432100', 'abcdefghij', '+14155552671']) {
    assert.equal(reasonOf(() => normalisePhone(input)), 'bad phone', `accepted ${input}`);
  }
});

test('the right code passes', () => {
  const code = '123456';
  const challenge = buildChallenge(SECRET, '+919876543210', BIND, code, NOW);

  assert.deepEqual(checkChallenge(SECRET, challenge, code, NOW + 1000), challenge);
});

test('a wrong code fails, including one digit out', () => {
  const challenge = buildChallenge(SECRET, '+919876543210', BIND, '123456', NOW);

  assert.equal(reasonOf(() => checkChallenge(SECRET, challenge, '123457', NOW)), 'wrong code');
  assert.equal(reasonOf(() => checkChallenge(SECRET, challenge, '000000', NOW)), 'wrong code');
});

test('the code expires', () => {
  const challenge = buildChallenge(SECRET, '+919876543210', BIND, '123456', NOW);

  assert.deepEqual(checkChallenge(SECRET, challenge, '123456', NOW + CODE_TTL_MS - 1), challenge);
  assert.equal(reasonOf(() => checkChallenge(SECRET, challenge, '123456', NOW + CODE_TTL_MS + 1)), 'expired');
});

test('a challenge cannot be edited after it is issued', () => {
  const code = '123456';
  const challenge = buildChallenge(SECRET, '+919876543210', BIND, code, NOW);

  // Swapping the number would let a worker point a real code at someone else.
  const otherPhone = { ...challenge, phone: '+919999999999' };
  assert.equal(reasonOf(() => checkChallenge(SECRET, otherPhone, code, NOW)), 'wrong code');

  // Swapping the terms would let one confirmation cover a different wage.
  const otherBind = { ...challenge, bind: 'b'.repeat(64) };
  assert.equal(reasonOf(() => checkChallenge(SECRET, otherBind, code, NOW)), 'wrong code');

  // Extending the deadline would make a stale code live forever.
  const later = { ...challenge, exp: challenge.exp + 60_000 };
  assert.equal(reasonOf(() => checkChallenge(SECRET, later, code, NOW)), 'wrong code');
});

test('a challenge issued by another deployment does not pass here', () => {
  const challenge = buildChallenge('y'.repeat(48), '+919876543210', BIND, '123456', NOW);

  assert.equal(reasonOf(() => checkChallenge(SECRET, challenge, '123456', NOW)), 'wrong code');
});

test('the secret is never recoverable from the challenge', () => {
  const challenge = buildChallenge(SECRET, '+919876543210', BIND, '123456', NOW);
  const serialised = JSON.stringify(challenge);

  assert.ok(!serialised.includes(SECRET), 'the secret leaked into the challenge');
  assert.ok(!serialised.includes('123456'), 'the code leaked into the challenge');
});

test('two challenges for the same code differ, so one cannot be recognised by its tag', () => {
  const a = buildChallenge(SECRET, '+919876543210', BIND, '123456', NOW);
  const b = buildChallenge(SECRET, '+919876543210', BIND, '123456', NOW);

  assert.notEqual(a.nonce, b.nonce);
  assert.notEqual(a.tag, b.tag);
});

test('malformed challenges are refused without throwing something else', () => {
  for (const value of [null, undefined, 'challenge', 42, {}, { phone: '+91', bind: BIND, exp: 'soon', nonce: 'n', tag: 't' }]) {
    assert.equal(reasonOf(() => checkChallenge(SECRET, value, '123456', NOW)), 'bad challenge', `on ${JSON.stringify(value)}`);
  }
});

test('a code that is not six digits never reaches the comparison', () => {
  const challenge = buildChallenge(SECRET, '+919876543210', BIND, '123456', NOW);

  for (const code of ['', '12345', '1234567', 'abcdef', '12 34 56']) {
    assert.equal(reasonOf(() => checkChallenge(SECRET, challenge, code, NOW)), 'wrong code', `on ${code}`);
  }
});

test('bind must be a SHA-256 digest', () => {
  assert.equal(checkBind(BIND), BIND);
  for (const value of ['', 'nope', 'A'.repeat(64), 'a'.repeat(63), 'a'.repeat(65), 64, null]) {
    assert.equal(reasonOf(() => checkBind(value)), 'bad challenge', `accepted ${String(value)}`);
  }
});

test('generated codes are six digits and not all the same', () => {
  const codes = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const code = generateCode();
    assert.match(code, /^\d{6}$/);
    codes.add(code);
  }
  assert.ok(codes.size > 150, `only ${codes.size} distinct codes in 200 draws`);
});

test('whether the code was texted or only shown cannot be rewritten', () => {
  const bind = 'a'.repeat(64);
  const shown = buildChallenge('s'.repeat(32), '+919876543210', bind, '123456', 1000, 'screen');
  assert.equal(checkChallenge('s'.repeat(32), shown, '123456', 2000).delivery, 'screen');
  assert.throws(() => checkChallenge('s'.repeat(32), { ...shown, delivery: 'sms' }, '123456', 2000), /wrong code/);
});
