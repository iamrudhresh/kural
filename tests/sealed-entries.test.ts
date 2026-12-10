// The statement prices live entries, so a seal that never looks at them proves
// nothing about the total. Each case here read "Seal intact" before the check.
import assert from 'node:assert';
import test from 'node:test';
import { checkEntries, type AppData, type Entry } from '@kural/core';
import { KEY_ALGORITHM, keyIdOf, publicKeyJwk, seal, type Sealed } from '@kural/evidence';

async function record(): Promise<AppData> {
  const pair = await crypto.subtle.generateKey(KEY_ALGORITHM, false, ['sign', 'verify']);
  const publicKey = publicKeyJwk(await crypto.subtle.exportKey('jwk', pair.publicKey));
  const sealer = { privateKey: pair.privateKey, keyId: await keyIdOf(publicKey) };
  const chain: Sealed[] = [];
  const entries: Entry[] = [];
  for (const [i, id] of ['e1', 'e2'].entries()) {
    const at = Date.UTC(2026, 11, i + 1);
    chain.push(await seal(chain, { type: 'entry', payload: { entryId: id, jobId: 'j1', day: 1, overtime_hours: 0, advance: 100 }, transcript: null, lang: 'ta', audioSha256: null, at: new Date(at).toISOString() }, sealer));
    entries.push({ id, jobId: 'j1', at, day: 1, overtime_hours: 0, advance: 100, status: 'confirmed', seq: i });
  }
  return { lang: 'ta', activeJobId: 'j1', jobs: [], entries, chain, keys: { [sealer.keyId]: publicKey } };
}

const clean = { changed: [], missing: [], removed: [], unsealed: [], ok: true };

test('untouched entries agree with the seal', async () => {
  const d = await record();
  assert.deepEqual(checkEntries(d.entries, d.chain), clean);
});

test('an edited amount, day, overtime or date is named', async () => {
  for (const patch of [{ advance: 600 }, { day: 0.5 }, { overtime_hours: 3 }, { at: 0 }, { jobId: 'j2' }]) {
    const d = await record();
    Object.assign(d.entries[1], patch);
    const check = checkEntries(d.entries, d.chain);
    assert.deepEqual(check.changed, ['e2'], JSON.stringify(patch));
    assert.equal(check.ok, false);
  }
});

test('a deleted entry and one hidden as replaced are caught', async () => {
  const gone = await record();
  gone.entries.pop();
  assert.deepEqual(checkEntries(gone.entries, gone.chain).missing, ['e2']);

  const hidden = await record();
  hidden.entries[0].status = 'replaced';
  assert.deepEqual(checkEntries(hidden.entries, hidden.chain).removed, ['e1']);
});

test('a row slipped in without a seal is reported', async () => {
  const d = await record();
  d.entries.push({ id: 'fake', jobId: 'j1', at: 0, day: 1, status: 'confirmed' });
  const check = checkEntries(d.entries, d.chain);
  assert.deepEqual(check.unsealed, ['fake']);
  assert.equal(check.ok, false);
});

test('a record with nothing sealed is not called altered', () => {
  const check = checkEntries([{ id: 'a', jobId: 'j', at: 0, day: 1, status: 'confirmed' }], []);
  assert.deepEqual(check, clean);
});
