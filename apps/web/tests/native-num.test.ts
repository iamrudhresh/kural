import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nativeRupees } from '../src/lib/flow/native-num.ts';

test('Tamil and Hindi amounts use their own digits, grouped the Indian way', () => {
  assert.equal(nativeRupees(340, 'ta'), 'ரூ. ௩௪௦');
  assert.equal(nativeRupees(100000, 'hi'), 'रु. १,००,०००');
  assert.equal(nativeRupees(-500, 'ta'), '−ரூ. ௫௦௦');
});

test('English keeps plain digits, so nothing extra is shown', () => {
  assert.equal(nativeRupees(340, 'en'), null);
});
