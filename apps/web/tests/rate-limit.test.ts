import assert from 'node:assert/strict';
import test from 'node:test';
import { callerOf, fixedWindow } from '../src/lib/rate-limit.ts';

test('the speech limit stops one caller, not the next, and opens again after the window', () => {
  const l = fixedWindow(3, 1000);
  assert.deepEqual([1, 2, 3, 4].map(() => l.take('a', 0)), [true, true, true, false]);
  assert.equal(l.take('b', 10), true, 'another caller is not affected');
  assert.equal(l.take('a', 999), false);
  assert.equal(l.take('a', 1000), true, 'a new window');
});

test('the limit keeps a bounded memory of callers', () => {
  const l = fixedWindow(1, 1000, 2);
  l.take('a', 0); l.take('b', 0); l.take('c', 0); // 'a' is forgotten
  assert.equal(l.take('a', 1), true);
});

test('the caller is the first forwarded address', () => {
  const r = new Request('http://x', { headers: { 'x-forwarded-for': '1.2.3.4, 10.0.0.1' } });
  assert.equal(callerOf(r), '1.2.3.4');
  assert.equal(callerOf(new Request('http://x')), 'unknown');
});
