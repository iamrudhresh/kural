import assert from 'node:assert';
import test from 'node:test';
import { createFlow, type Deps } from '../src/features/wage-record/controller.ts';
import { buildDemo } from '../src/lib/demo.ts';
import { I18N } from '@kural/core';
import { totals } from '@kural/core';
import { emptyData } from '../src/lib/store.ts';
import type { AppData } from '@kural/core';
import { understand } from '../src/lib/understand.ts';
import type { ListenResult } from '../src/lib/voice.ts';
import { KEY_ALGORITHM, keyIdOf, publicKeyJwk } from '@kural/evidence';
import type { Sealer } from '../src/lib/sealer.ts';

/** A signing key for the fake phone. Real crypto, no IndexedDB. */
async function testSealer(): Promise<Sealer> {
  const pair = await crypto.subtle.generateKey(KEY_ALGORITHM, false, ['sign', 'verify']);
  const publicKey = publicKeyJwk(await crypto.subtle.exportKey('jwk', pair.publicKey));
  return { privateKey: pair.privateKey, publicKey, keyId: await keyIdOf(publicKey), persistent: true };
}

const NOW = new Date(2026, 10, 30, 20).getTime();

/** The real flow and parser, with the phone's microphone and storage faked. */
function phone(heard: ListenResult[] = [], saved: AppData = emptyData(), sealer?: Promise<Sealer | null>) {
  const speaks = heard.length > 0;
  let next = 0;
  let stored = saved;
  const clips: string[] = [];
  const deps: Deps = {
    voice: {
      canListen: () => speaks,
      listen: async () => heard.shift() || { error: 'no-speech' },
      recordClip: async () => null,
      speak: async () => true,
      play: () => {},
    },
    store: {
      load: () => stored,
      save: (data) => { stored = data; },
      putClip: async (id, blob) => {
        clips.push(id);
        const { sha256Bytes } = await import('@kural/evidence');
        return sha256Bytes(await blob.arrayBuffer());
      },
      getClip: async () => null,
      clipDigest: async () => null,
      clearClips: async () => { clips.length = 0; },
      id: () => `${saved.entries.length}-id${next++}`,
    },
    parse: (body) => understand(body),
    place: async () => null,
    now: () => NOW,
    sealer: sealer ? () => sealer : async () => null,
    // No network in tests. The anchor path has its own tests against real DER.
    anchor: async () => ({ anchor: null, skipped: 'offline' as const }),
  };
  const flow = createFlow(deps);
  void flow.init('');
  const due = () => {
    const { data } = flow.getState();
    const job = data.jobs.find((j) => j.id === data.activeJobId)!;
    return totals(job, data.entries).due;
  };
  return { flow, due, clips, saved: () => stored };
}

/** A Tamil-speaking phone with the 19-day example loaded. */
async function demoPhone(heard: ListenResult[] = []) {
  const p = phone(heard);
  p.flow.setLang('ta');
  await p.flow.loadDemo();
  return p;
}

test('Load demo gives the same totals on every day of the week', () => {
  for (let date = 1; date <= 7; date++) {
    const today = new Date(2026, 11, date, 20);
    let n = 0;
    const { job, entries } = buildDemo(today.getTime(), () => `id${n++}`);
    const t = totals(job, entries);
    assert.deepEqual([t.days, t.earned, t.received, t.due], [19, 15200, 4000, 11200], today.toDateString());
    assert.ok(entries.every((e) => e.at >= job.createdAt && e.at < new Date(today).setHours(0, 0, 0, 0)));
  }
});

test('past entries are not described as today', () => {
  const entry = { overtime_hours: 2, advance: 200 };
  for (const [lang, today] of [['ta', 'இன்னைக்கு'], ['hi', 'आज']] as const) {
    const t = I18N[lang];
    assert.ok(t.entryParts(entry, t.day[1]).startsWith(today));
    assert.ok(!t.entryParts(entry, t.day[1], false).includes(today));
  }
});

test('a spoken day is read back, then saved only after yes', async () => {
  const p = await demoPhone();
  await p.flow.submitText('Innikku full day velai, rendu mani neram overtime, 200 advance vaanginen');
  assert.equal(p.flow.getState().mode, 'confirm');
  assert.equal(p.due(), 11200, 'nothing saved before yes');
  await p.flow.submitText('aama');
  assert.equal(p.due(), 12000);
  assert.equal(p.flow.getState().confirm, null);
  assert.equal(p.saved().entries.length, p.flow.getState().data.entries.length, 'saved to the phone');
});

test('new job, maistry step, payment, balance and statement', async () => {
  const p = phone();
  p.flow.setLang('hi');
  await p.flow.submitText('नया काम ठेकेदार रमेश रोज 750 रुपये');
  await p.flow.yes();
  assert.ok(p.flow.getState().maistry, 'asks the maistry to confirm');
  p.flow.skipMaistry();
  await p.flow.submitText('आज पूरा दिन काम किया');
  await p.flow.yes();
  await p.flow.submitText('रमेश ने 200 रुपये दिए');
  await p.flow.yes();
  assert.equal(p.due(), 550);
  await p.flow.submitText('कितना बाकी है');
  assert.match(p.flow.getState().reply, /550/);
  await p.flow.submitText('मेरा हिसाब दो');
  assert.equal(p.flow.getState().view, 'statement');
});

test('undo marks the entry replaced and keeps it', async () => {
  const p = await demoPhone();
  const count = p.flow.getState().data.entries.length;
  await p.flow.submitText('delete the last entry');
  await p.flow.yes();
  const { entries } = p.flow.getState().data;
  assert.equal(entries.length, count);
  assert.equal(entries.filter((e) => e.status === 'replaced').length, 1);
});

test('two sentences it cannot read open the buttons', async () => {
  const p = await demoPhone();
  await p.flow.submitText('the weather is nice');
  assert.equal(p.flow.getState().fallback, null);
  await p.flow.submitText('the weather is nice');
  assert.ok(p.flow.getState().fallback);
  p.flow.editFallback({ day: 0.5, advance: '100' });
  await p.flow.saveFallback();
  assert.equal(p.due(), 11200 + 400 - 100);
});

test('two noes open the buttons and nothing is saved', async () => {
  const p = await demoPhone();
  for (let i = 0; i < 2; i++) {
    await p.flow.submitText('full day today');
    await p.flow.no();
  }
  assert.ok(p.flow.getState().fallback);
  assert.equal(p.due(), 11200);
});

test('speaking: yes is heard after the read-back and the recording is kept', async () => {
  const audio = new Blob(['x']);
  const p = await demoPhone([{ transcript: 'full day today', error: null, audio }, { transcript: 'aama', error: null, audio }]);
  await p.flow.micTap();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(p.due(), 12000);
  assert.equal(p.clips.length, 1);
});

test('unheard audio is kept, marked to check', async () => {
  const p = await demoPhone([{ error: 'no-speech', audio: new Blob(['x']) }]);
  await p.flow.micTap();
  assert.equal(p.flow.getState().data.entries.filter((e) => e.status === 'to_check').length, 1);
  assert.equal(p.due(), 11200);
});

test('the example link never overwrites saved work', async () => {
  const first = phone();
  await first.flow.init('?demo=1&lang=hi');
  assert.equal(first.due(), 11200);
  assert.equal(first.flow.getState().data.lang, 'hi');
  await first.flow.submitText('आज पूरा दिन काम किया');
  await first.flow.yes();
  const again = phone([], first.saved());
  await again.flow.init('?demo=1');
  assert.equal(again.due(), 12000);
});

test('a day spoken as yesterday is saved against yesterday', async () => {
  const p = await demoPhone();
  const before = p.flow.getState().data.entries.length;
  await p.flow.submitText('nethu full day velai');
  await p.flow.submitText('aama');

  const entries = p.flow.getState().data.entries;
  assert.equal(entries.length, before + 1, 'the entry was saved');
  const saved = entries[entries.length - 1];
  const dayMs = 24 * 60 * 60 * 1000;
  assert.equal(
    new Date(saved.at).toDateString(),
    new Date(NOW - dayMs).toDateString(),
    'stamped yesterday, not today',
  );
});

// ---------- The seal, through the real flow ----------

/** A phone with a signing key, one job set up, and one day recorded. */
async function sealedPhone(sentence = 'आज पूरा दिन काम किया') {
  const sealer = testSealer();
  const p = phone([], emptyData(), sealer);
  p.flow.setLang('hi');
  await p.flow.submitText('नया काम ठेकेदार रमेश रोज 750 रुपये');
  await p.flow.yes();
  p.flow.skipMaistry();
  await p.flow.submitText(sentence);
  await p.flow.yes();
  return { ...p, sealer: await sealer };
}

test('a spoken entry is signed, and the chain verifies', async () => {
  const p = await sealedPhone('full day today');
  const data = p.saved();

  const chain = data.chain ?? [];
  assert.ok(chain.length > 0, 'the entry should have been sealed');
  assert.equal(chain[0].prevHash, '0'.repeat(64));

  const entry = data.entries.at(-1)!;
  assert.equal(typeof entry.seq, 'number', 'the entry points into the chain');
  assert.equal(chain[entry.seq!].seq, entry.seq);

  // The signing key is recorded so a statement can be re-checked later.
  assert.deepEqual(Object.keys(data.keys ?? {}), [p.sealer!.keyId]);

  const verdict = await p.flow.verify();
  assert.equal(verdict!.ok, true, 'a freshly sealed chain must verify');
});

test('a typed entry is sealed with no clip digest, and says so', async () => {
  const p = await sealedPhone();
  const entry = p.saved().entries.at(-1)!;
  const record = p.saved().chain![entry.seq!];
  assert.equal(record.audioSha256, null, 'nothing was recorded, so nothing is claimed');
  assert.equal(entry.hasAudio, false);
});

test('a SPOKEN entry seals the digest of the clip that was stored', async () => {
  const bytes = new Uint8Array([1, 2, 3, 4]);
  const spoken = { transcript: 'आज पूरा दिन काम किया', error: null, audio: new Blob([bytes]) };
  const sealer = testSealer();
  const p = phone([spoken], emptyData(), sealer);
  p.flow.setLang('hi');
  await p.flow.submitText('नया काम ठेकेदार रमेश रोज 750 रुपये');
  await p.flow.yes();
  p.flow.skipMaistry();
  await p.flow.micTap();
  await p.flow.yes();

  const entry = p.saved().entries.at(-1)!;
  const record = p.saved().chain![entry.seq!];

  assert.equal(entry.hasAudio, true);
  assert.match(record.audioSha256!, /^[0-9a-f]{64}$/);
  assert.equal(record.audioSha256, entry.audioSha256, 'entry and record agree');

  // And it is the digest of those exact bytes, not of anything else.
  const { sha256Bytes } = await import('@kural/evidence');
  assert.equal(record.audioSha256, await sha256Bytes(bytes));
  assert.equal(record.transcript, 'आज पूरा दिन काम किया');
});

test('editing a saved amount makes the chain report that entry', async () => {
  const p = await sealedPhone('full day today');
  const data = p.saved();

  // Reach past the app and change the sealed record, as an attacker with
  // access to the phone's storage would.
  const entry = data.entries.at(-1)!;
  (data.chain![entry.seq!].payload as { advance: number }).advance = 5000;

  const verdict = await p.flow.verify();
  assert.equal(verdict!.ok, false);
  assert.equal(verdict!.firstBreak, entry.seq);
  assert.deepEqual(verdict!.records[entry.seq!].problems, ['content changed after sealing']);
});

test('a phone with no signing key still saves the wage, just unsealed', async () => {
  const p = phone([], emptyData()); // no sealer
  p.flow.setLang('hi');
  await p.flow.submitText('नया काम ठेकेदार रमेश रोज 750 रुपये');
  await p.flow.yes();
  p.flow.skipMaistry();
  await p.flow.submitText('आज पूरा दिन काम किया');
  await p.flow.yes();

  const data = p.saved();
  assert.equal(data.entries.length, 1, 'the day is recorded whatever the crypto does');
  assert.equal(data.entries[0].seq, undefined, 'and is marked unsealed');
  assert.equal(await p.flow.verify(), null, 'nothing sealed is not the same as intact');
});
