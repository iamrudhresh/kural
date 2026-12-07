import assert from 'node:assert';
import test from 'node:test';
import { chooseEngine, sttAvailable } from '../src/lib/stt.ts';

const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;

test('no credentials means no server engine, so the browser is used', () => {
  assert.equal(chooseEngine(env({})), null);
  assert.equal(sttAvailable(env({})), false);
});

test('Sarvam is used when only Sarvam is configured', () => {
  assert.equal(chooseEngine(env({ SARVAM_API_KEY: 'k' })), 'sarvam');
  assert.equal(sttAvailable(env({ SARVAM_API_KEY: 'k' })), true);
});

test('Bhashini is used when only Bhashini is configured', () => {
  assert.equal(chooseEngine(env({ BHASHINI_USER_ID: 'u', BHASHINI_API_KEY: 'k' })), 'bhashini');
});

test('Sarvam wins when both are configured, because its quota is predictable', () => {
  assert.equal(
    chooseEngine(env({ SARVAM_API_KEY: 'k', BHASHINI_USER_ID: 'u', BHASHINI_API_KEY: 'k2' })),
    'sarvam',
  );
});

test('STT_ENGINE overrides the preference when that engine is configured', () => {
  const both = { SARVAM_API_KEY: 'k', BHASHINI_USER_ID: 'u', BHASHINI_API_KEY: 'k2' };
  assert.equal(chooseEngine(env({ ...both, STT_ENGINE: 'bhashini' })), 'bhashini');
  assert.equal(chooseEngine(env({ ...both, STT_ENGINE: 'sarvam' })), 'sarvam');
});

test('STT_ENGINE naming an unconfigured engine is ignored rather than failing', () => {
  // Asking for Bhashini without its credentials must not take the app offline.
  assert.equal(chooseEngine(env({ SARVAM_API_KEY: 'k', STT_ENGINE: 'bhashini' })), 'sarvam');
  assert.equal(chooseEngine(env({ STT_ENGINE: 'sarvam' })), null);
});
