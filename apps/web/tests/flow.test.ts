import assert from 'node:assert';
import test from 'node:test';
import { createFlow, type Deps } from '../src/features/wage-record/controller.ts';
import { buildDemo } from '../src/lib/demo.ts';
import { I18N } from '@kural/core';
import { checkEntries, checkJobTerms, totals } from '@kural/core';
import { emptyData } from '../src/lib/store.ts';
import type { AppData } from '@kural/core';
import { understand } from '../src/lib/understand.ts';
import type { ListenResult } from '../src/lib/voice.ts';
import { KEY_ALGORITHM, countersign, encodeAnswer, keyIdOf, publicKeyJwk, signAttestation, verifyAttestation } from '@kural/evidence';
import { readCountersignatures } from '../src/lib/countersign.ts';
import type { PublicKeyJwk } from '@kural/evidence';
import { termsDigest } from '../src/lib/attest-client.ts';
import { normalisePhone } from '../src/lib/otp.ts';
import type { Sealer } from '../src/lib/sealer.ts';

/** A signing key for the fake phone. Real crypto, no IndexedDB. */
async function testSealer(): Promise<Sealer> {
  const pair = await crypto.subtle.generateKey(KEY_ALGORITHM, false, ['sign', 'verify']);
  const publicKey = publicKeyJwk(await crypto.subtle.exportKey('jwk', pair.publicKey));
  return { privateKey: pair.privateKey, publicKey, keyId: await keyIdOf(publicKey), persistent: true };
}

const NOW = new Date(2026, 10, 30, 20).getTime();

/** A server that vouches for nothing, for the tests that never ask it to. */
const refusingAttest: Deps['attest'] = {
  terms: termsDigest,
  start: () => Promise.reject(new Error('no attestation server in this test')),
  verify: () => Promise.reject(new Error('no attestation server in this test')),
};

/**
 * A stand-in for our own server: real ECDSA, real signatures, one known code.
 * Real crypto on purpose — a stub that returned `{ok:true}` would let a broken
 * signature path pass the tests that matter most.
 */
async function attestingServer(code = '123456'): Promise<Deps['attest'] & { publicKey: PublicKeyJwk }> {
  const pair = await crypto.subtle.generateKey(KEY_ALGORITHM, true, ['sign', 'verify']);
  const publicKey = publicKeyJwk(await crypto.subtle.exportKey('jwk', pair.publicKey));
  return {
    publicKey,
    terms: termsDigest,
    start: async (phoneNumber, bind) => ({
      challenge: { phone: normalisePhone(phoneNumber), bind, exp: Date.now() + 300_000, nonce: 'n', tag: 't' },
      delivery: 'screen' as const,
      code,
      expiresAt: Date.now() + 300_000,
    }),
    verify: async (challenge, given) => {
      if (given !== code) throw new Error('that code did not match');
      const signed = await signAttestation(
        { v: 1, phone: challenge.phone, bind: challenge.bind, verifiedAt: new Date(NOW).toISOString() },
        pair.privateKey,
        publicKey,
      );
      return { ...signed, publicKey };
    },
  };
}

/** The real flow and parser, with the phone's microphone and storage faked. */
function phone(
  heard: ListenResult[] = [],
  saved: AppData = emptyData(),
  sealer?: Promise<Sealer | null>,
  attest?: Deps['attest'],
  /** What speech recognition hears in the maistry's clip. */
  maistrySaid: string | null = null,
) {
  const speaks = heard.length > 0;
  let next = 0;
  let stored = saved;
  const clips: string[] = [];
  const listenCalls: Array<{ lang: string; mode?: string }> = [];
  const deps: Deps = {
    voice: {
      canListen: () => speaks,
      canRecord: () => speaks,
      listen: async (lang, mode) => { listenCalls.push({ lang, mode }); return heard.shift() || { error: 'no-speech' }; },
      recordClip: async () => new Blob(['maistry']),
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
    transcribe: async () => maistrySaid,
    place: async () => null,
    now: () => NOW,
    sealer: sealer ? () => sealer : async () => null,
    // No network in tests. The anchor path has its own tests against real DER.
    anchor: async () => ({ anchor: null, skipped: 'offline' as const }),
    attest: attest ?? refusingAttest,
  };
  const flow = createFlow(deps);
  void flow.init('');
  const due = () => {
    const { data } = flow.getState();
    const job = data.jobs.find((j) => j.id === data.activeJobId)!;
    return totals(job, data.entries).due;
  };
  return { flow, due, clips, listenCalls, saved: () => stored };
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

test('spoken language is independent from the interface language and routes mixed speech', async () => {
  const p = phone([{ error: 'no-speech' }]);
  p.flow.setLang('en');
  p.flow.setSpeechMode('ta-en');
  await p.flow.micTap();
  assert.deepEqual(p.listenCalls[0], { lang: 'ta-IN', mode: 'codemix' });
  assert.equal(p.saved().lang, 'en');
  assert.equal(p.saved().speechMode, 'ta-en');
  assert.match(I18N.en.notHeard, /could not hear/i);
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
  // The yes is heard on a listen the read-back starts without awaiting it. Wait for
  // that to land rather than a fixed 20 ms, which failed when the suite ran under load.
  for (let i = 0; i < 100 && p.due() !== 12000; i++) await new Promise((resolve) => setTimeout(resolve, 20));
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

test('a sentence handed over by Flow is read back and saved only after yes', async () => {
  const p = await demoPhone();
  await p.flow.init(`?say=${encodeURIComponent('full day today')}&from=flow`);
  assert.equal(p.due(), 11200, 'nothing is saved by the hand-over itself');
  assert.ok(p.flow.getState().reply, 'the read-back is shown');
  await p.flow.yes();
  assert.equal(p.due(), 12000);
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

// ---------- Binding the maistry to a number ----------

/** A phone with a signing key, a job agreed, and a server willing to vouch. */
async function phoneWithJob(code = '123456') {
  const server = await attestingServer(code);
  const p = phone([], emptyData(), testSealer(), server);
  p.flow.setLang('hi');
  await p.flow.submitText('नया काम ठेकेदार रमेश रोज 750 रुपये');
  await p.flow.yes();
  p.flow.skipMaistry();
  const job = () => p.saved().jobs[0];
  return { ...p, server, job };
}

test('binding the maistry seals an attestation the server really signed', async () => {
  const p = await phoneWithJob();

  p.flow.openOtp(p.job().id);
  p.flow.editOtpPhone('9876543210');
  await p.flow.sendOtp();
  await p.flow.submitOtp('123456');

  const job = p.job();
  assert.equal(job.maistryPhone, '+919876543210');
  assert.ok(job.maistryAttestation, 'nothing was attested');

  // The signature is checked against the server key, not merely present.
  assert.equal(
    await verifyAttestation(job.maistryAttestation!, p.server.publicKey),
    true,
    'the stored attestation does not verify',
  );
});

test('the attestation covers these job terms, so it cannot be moved to another job', async () => {
  const p = await phoneWithJob();
  p.flow.openOtp(p.job().id);
  p.flow.editOtpPhone('9876543210');
  await p.flow.sendOtp();
  await p.flow.submitOtp('123456');

  const job = p.job();
  const theseTerms = await termsDigest(job);
  const otherTerms = await termsDigest({ ...job, rate: 600 });

  assert.equal(await verifyAttestation(job.maistryAttestation!, p.server.publicKey, theseTerms), true);
  assert.equal(
    await verifyAttestation(job.maistryAttestation!, p.server.publicKey, otherTerms),
    false,
    'an agreement to 750 would also pass as an agreement to 600',
  );
});

test('the binding joins the same chain, and the chain still verifies', async () => {
  const p = await phoneWithJob();
  p.flow.openOtp(p.job().id);
  p.flow.editOtpPhone('9876543210');
  await p.flow.sendOtp();
  await p.flow.submitOtp('123456');

  const chain = p.saved().chain ?? [];
  const sealedPhone = chain.find((r) => (r.payload as { by?: string }).by === 'maistry-phone');
  assert.ok(sealedPhone, 'the binding was not sealed into the chain');
  assert.equal((sealedPhone!.payload as { phone: string }).phone, '+919876543210');

  const verdict = await p.flow.verify();
  assert.equal(verdict!.ok, true, 'adding the binding broke the chain');
});

test('a wrong code changes nothing and says so', async () => {
  const p = await phoneWithJob();
  p.flow.openOtp(p.job().id);
  p.flow.editOtpPhone('9876543210');
  await p.flow.sendOtp();
  await p.flow.submitOtp('000000');

  assert.equal(p.job().maistryPhone, undefined, 'a wrong code still bound the number');
  assert.equal(p.job().maistryAttestation, undefined);
  assert.ok(p.flow.getState().otp, 'the box closed on a failed code');
  assert.match(p.flow.getState().otp!.error ?? '', /did not match/);
});

test('a server that cannot be reached leaves the wage record untouched', async () => {
  const p = await phoneWithJob();
  p.flow.openOtp(p.job().id);
  p.flow.editOtpPhone('9876543210');
  // refusingAttest is not in play here, so break the one we have
  p.server.start = () => Promise.reject(new Error('no connection'));
  await p.flow.sendOtp();

  assert.equal(p.flow.getState().otp!.step, 'phone', 'it advanced without sending anything');
  assert.match(p.flow.getState().otp!.error ?? '', /no connection/);
  assert.equal(p.saved().entries.length, 0);
});

test('the demo code is only shown when there was no gateway to send it through', async () => {
  const p = await phoneWithJob();
  p.flow.openOtp(p.job().id);
  p.flow.editOtpPhone('9876543210');
  await p.flow.sendOtp();

  const box = p.flow.getState().otp!;
  assert.equal(box.delivery, 'screen');
  assert.equal(box.demoCode, '123456', 'the demo path must show the code or it cannot be demonstrated');

  // ...and when it really was sent, the code must never come back to the client.
  p.server.start = async (phoneNumber, bind) => ({
    challenge: { phone: normalisePhone(phoneNumber), bind, exp: Date.now() + 300_000, nonce: 'n', tag: 't' },
    delivery: 'sms' as const,
    expiresAt: Date.now() + 300_000,
  });
  p.flow.openOtp(p.job().id);
  p.flow.editOtpPhone('9876543210');
  await p.flow.sendOtp();

  assert.equal(p.flow.getState().otp!.demoCode, null, 'the code leaked back on the SMS path');
});

// --- The agreed rate ------------------------------------------------------
// Until 8 Dec 2026 the rate lived only in localStorage. Every wage and the
// total are days x rate, so editing it there rewrote the whole statement while
// the seal panel still read "seal intact". These tests hold that shut.

test('creating a job seals its terms onto the chain', async () => {
  const p = await sealedPhone('full day today');
  const data = p.saved();

  const jobRecords = (data.chain ?? []).filter((r) => r.type === 'job');
  assert.equal(jobRecords.length, 1, 'exactly one job record');

  const payload = jobRecords[0].payload as Record<string, unknown>;
  assert.equal(payload.rate, 750);
  assert.equal(payload.jobId, data.jobs[0].id);
  assert.equal(payload.maistry, 'रमेश');

  // It must be the FIRST record: the terms are agreed before any day is priced.
  assert.equal(jobRecords[0].seq, 0);

  // And it has to actually verify, not merely exist.
  const verdict = await p.flow.verify();
  assert.equal(verdict?.ok, true, 'chain with a job record still verifies');
});

test('an untampered job reports its rate as sealed and matching', async () => {
  const p = await sealedPhone('full day today');
  const data = p.saved();
  const check = checkJobTerms(data.jobs[0], data.chain);
  assert.equal(check.status, 'match');
  assert.equal(check.status === 'match' && check.sealed.rate, 750);
});

test('THE ATTACK: rewriting the rate in storage is caught, though the chain still verifies', async () => {
  const p = await sealedPhone('full day today');
  const data = p.saved();

  const before = totals(data.jobs[0], data.entries);
  const tampered = { ...data.jobs[0], rate: 1500 };
  const after = totals(tampered, data.entries);

  // The edit really does move money — this is why it matters.
  assert.ok(after.earned > before.earned, 'editing the rate changes what is owed');

  // The chain itself is untouched and still verifies. That is the whole point:
  // chain integrity alone would have reported "seal intact" over a doubled wage.
  const verdict = await p.flow.verify();
  assert.equal(verdict?.ok, true);

  // The terms check is what catches it.
  const check = checkJobTerms(tampered, data.chain);
  assert.equal(check.status, 'mismatch');
  if (check.status !== 'mismatch') return;
  assert.deepEqual(check.fields, ['rate']);
  assert.equal(check.sealed.rate, 750);
  assert.equal(check.live.rate, 1500);
});

test('removing the job record is reported as unsealed, never as matching', async () => {
  const p = await sealedPhone('full day today');
  const data = p.saved();
  const withoutTerms = (data.chain ?? []).filter((r) => r.type !== 'job');
  assert.equal(checkJobTerms({ ...data.jobs[0], rate: 1500 }, withoutTerms).status, 'unsealed');
});

test('a phone with no signing key saves the job unsealed rather than losing it', async () => {
  const p = phone([], emptyData());
  p.flow.setLang('hi');
  await p.flow.submitText('नया काम ठेकेदार रमेश रोज 750 रुपये');
  await p.flow.yes();
  const data = p.saved();
  assert.equal(data.jobs.length, 1, 'the job is still saved');
  assert.equal(data.jobs[0].rate, 750);
  assert.equal(checkJobTerms(data.jobs[0], data.chain).status, 'unsealed');
});

// ---------- What the maistry actually said ----------

async function maistryPhoneSays(said: string | null) {
  const p = phone([], emptyData(), testSealer(), undefined, said);
  p.flow.setLang('hi');
  await p.flow.submitText('नया काम ठेकेदार रमेश रोज 750 रुपये');
  await p.flow.yes();
  await p.flow.recordMaistry();
  const record = p.saved().chain!.find((r) => (r.payload as { by?: string }).by === 'maistry')!;
  return { ...p, job: p.saved().jobs[0], record, payload: record.payload as { rateCheck: string; rate: number } };
}

test('the job is confirmed only when the maistry says the agreed rate', async () => {
  const p = await maistryPhoneSays('हाँ 750 रुपये');
  assert.equal(p.job.confirmed, true);
  assert.equal(p.payload.rateCheck, 'matches');
  assert.equal(p.payload.rate, 750);
  assert.equal(p.record.transcript, 'हाँ 750 रुपये');
  assert.equal((await p.flow.verify())!.records[p.record.seq].problems.includes('content changed after sealing'), false);
});

test('a different rate is kept as a recording but does not confirm', async () => {
  const p = await maistryPhoneSays('600 रुपये');
  assert.equal(p.job.confirmed, false);
  assert.equal(p.payload.rateCheck, 'differs');
  assert.ok(p.job.confirmAudioId, 'the recording is evidence either way');
});

test('a clip nobody could read is recorded but not confirmed', async () => {
  const p = await maistryPhoneSays(null);
  assert.equal(p.job.confirmed, false);
  assert.equal(p.payload.rateCheck, 'unheard');
  assert.ok(p.job.confirmAudioId);
});

test('the example does not claim a maistry recording it does not have', () => {
  let n = 0;
  const { job } = buildDemo(NOW, () => `id${n++}`);
  assert.equal(job.confirmed, false);
  assert.equal(job.confirmedAt, undefined);
});

test('a genuine undo is sealed, so it does not read as tampering', async () => {
  const p = phone([], emptyData(), testSealer());
  p.flow.setLang('ta');
  await p.flow.loadDemo();
  await p.flow.submitText('delete the last entry');
  await p.flow.yes();
  const { entries, chain } = p.flow.getState().data;
  assert.equal(entries.filter((e) => e.status === 'replaced').length, 1);
  assert.equal(checkEntries(entries, chain).ok, true);
  assert.equal((await p.flow.verify())!.ok, true);
});

async function jobWithSigner() {
  const own = await testSealer();
  const p = phone([], emptyData(), Promise.resolve(own));
  p.flow.setLang('ta');
  await p.flow.loadDemo();
  const job = p.flow.getState().data.jobs[0];
  const request = { jobId: job.id, maistry: job.maistry, site: job.site, rate: job.rate, role: 'maistry' as const };
  p.flow.openCountersign(job.id, 'maistry');
  return { p, own, job, request };
}

test('a refusal signed on a second phone is sealed with the same standing as a yes', async () => {
  const { p, job, request } = await jobWithSigner();
  const answer = encodeAnswer(await countersign(request, 'refuse', await testSealer(), new Date(NOW).toISOString()));
  assert.equal(await p.flow.acceptCountersign(answer), true);
  assert.equal(p.flow.getState().countersign!.done, 'refuse');
  const { chain } = p.flow.getState().data;
  const [read] = await readCountersignatures(job, chain);
  assert.deepEqual([read.role, read.verdict, read.valid], ['maistry', 'refuse', true]);
  assert.equal((await p.flow.verify())!.ok, true);
});

test("the worker's own phone cannot sign as the maistry", async () => {
  const { p, own, request } = await jobWithSigner();
  const before = p.flow.getState().data.chain!.length;
  const answer = encodeAnswer(await countersign(request, 'agree', own, new Date(NOW).toISOString()));
  assert.equal(await p.flow.acceptCountersign(answer), false);
  assert.match(p.flow.getState().countersign!.error!, /this same phone/);
  assert.equal(p.flow.getState().data.chain!.length, before);
});

test('a signature over other terms, or another QR, is refused with a reason', async () => {
  const { p, request } = await jobWithSigner();
  const other = encodeAnswer(await countersign({ ...request, rate: 600 }, 'agree', await testSealer(), new Date(NOW).toISOString()));
  assert.equal(await p.flow.acceptCountersign(other), false);
  assert.match(p.flow.getState().countersign!.error!, /different terms/);
  assert.equal(await p.flow.acceptCountersign('https://example.com'), false);
  assert.match(p.flow.getState().countersign!.error!, /not a signature/);
});

test('a countersignature stops counting if the rate is changed afterwards', async () => {
  const { p, job, request } = await jobWithSigner();
  await p.flow.acceptCountersign(encodeAnswer(await countersign(request, 'agree', await testSealer(), new Date(NOW).toISOString())));
  const [read] = await readCountersignatures({ ...job, rate: 600 }, p.flow.getState().data.chain);
  assert.equal(read.valid, false);
});

async function savedCopy() {
  const old = phone([], emptyData(), testSealer());
  old.flow.setLang('ta');
  await old.flow.loadDemo();
  return JSON.stringify(await old.flow.exportBundle());
}

test('a saved copy restores onto a new phone, which then adds to it with its own key', async () => {
  const text = await savedCopy();
  const fresh = phone([], emptyData(), testSealer());
  fresh.flow.setLang('ta');
  assert.equal(await fresh.flow.restore(text), null);
  assert.equal(fresh.due(), 11200);
  await fresh.flow.submitText('full day today');
  await fresh.flow.yes();
  const { data } = fresh.flow.getState();
  assert.equal(data.jobs.length, 1);
  assert.equal(Object.keys(data.keys!).length, 2, 'the old key and the new one');
  assert.equal((await fresh.flow.verify())!.ok, true);
  assert.equal(checkEntries(data.entries, data.chain).ok, true);
});

test('an altered copy is not restored, and nor is anything over an existing record', async () => {
  const altered = JSON.parse(await savedCopy());
  altered.data.entries[0].advance = 9000;
  const fresh = phone([], emptyData(), testSealer());
  assert.match((await fresh.flow.restore(JSON.stringify(altered)))!, /does not match its seal/);
  assert.equal(fresh.flow.getState().data.jobs.length, 0);

  assert.match((await fresh.flow.restore('nonsense'))!, /not a Kural Saatchi record/);

  const used = await demoPhone();
  assert.match((await used.flow.restore(await savedCopy()))!, /already has a record/);
});

test('any older entry can be marked wrong; it is kept and the seal still agrees', async () => {
  const p = phone([], emptyData(), testSealer());
  p.flow.setLang('ta');
  await p.flow.loadDemo();
  const oldest = [...p.flow.getState().data.entries].filter((e) => e.day === 1).sort((a, b) => a.at - b.at)[0];
  const count = p.flow.getState().data.entries.length;
  await p.flow.withdrawEntry(oldest.id);
  await p.flow.withdrawEntry(oldest.id);
  const { entries, chain } = p.flow.getState().data;
  assert.equal(p.due(), 11200 - 800);
  assert.equal(entries.length, count, 'kept, not erased');
  assert.equal(chain!.filter((r) => (r.payload as { kind?: string }).kind === 'withdraw').length, 1, 'noted once');
  assert.equal(checkEntries(entries, chain).ok, true);
  assert.equal((await p.flow.verify())!.ok, true);
});

test('a co-worker signs as witness, and one phone cannot be both maistry and witness', async () => {
  const { p, job, request } = await jobWithSigner();
  const maistry = await testSealer();
  const at = new Date(NOW).toISOString();
  await p.flow.acceptCountersign(encodeAnswer(await countersign(request, 'refuse', maistry, at)));

  p.flow.openCountersign(job.id, 'witness');
  const asWitness = { ...request, role: 'witness' as const };
  assert.equal(await p.flow.acceptCountersign(encodeAnswer(await countersign(asWitness, 'agree', maistry, at))), false);
  assert.match(p.flow.getState().countersign!.error!, /already signed as the maistry/);

  assert.equal(await p.flow.acceptCountersign(encodeAnswer(await countersign(asWitness, 'agree', await testSealer(), at))), true);
  const read = await readCountersignatures(job, p.flow.getState().data.chain);
  assert.deepEqual(read.map((r) => [r.role, r.verdict, r.valid]), [['maistry', 'refuse', true], ['witness', 'agree', true]]);
});

test('an answer for the other role is not taken by mistake', async () => {
  const { p, job, request } = await jobWithSigner();
  p.flow.openCountersign(job.id, 'witness');
  const answer = encodeAnswer(await countersign(request, 'agree', await testSealer(), new Date(NOW).toISOString()));
  assert.equal(await p.flow.acceptCountersign(answer), false);
  assert.match(p.flow.getState().countersign!.error!, /signed as the maistry/);
});

test('scanning the same answer twice does not count it twice', async () => {
  const { p, job, request } = await jobWithSigner();
  const answer = encodeAnswer(await countersign(request, 'agree', await testSealer(), new Date(NOW).toISOString()));
  assert.equal(await p.flow.acceptCountersign(answer), true);
  p.flow.openCountersign(job.id, 'maistry');
  assert.equal(await p.flow.acceptCountersign(answer), false);
  assert.match(p.flow.getState().countersign!.error!, /already saved/);
  assert.equal((await readCountersignatures(job, p.flow.getState().data.chain)).length, 1);
});

test('a phone that has lost its key does not claim to have saved anything', async () => {
  const { p, job, request } = await jobWithSigner();
  const copy = structuredClone(p.flow.getState().data);
  const keyless = phone([], copy);
  keyless.flow.openCountersign(job.id, 'maistry');
  const answer = encodeAnswer(await countersign(request, 'agree', await testSealer(), new Date(NOW).toISOString()));
  assert.equal(await keyless.flow.acceptCountersign(answer), false);
  assert.match(keyless.flow.getState().countersign!.error!, /cannot sign/);

  const sealed = copy.entries.find((e) => e.seq !== undefined)!;
  await keyless.flow.withdrawEntry(sealed.id);
  assert.equal(keyless.flow.getState().data.entries.find((e) => e.id === sealed.id)!.status, 'confirmed');
});

test('loading the example after real days keeps their seals', async () => {
  const p = await sealedPhone('full day today');
  await p.flow.loadDemo();
  await p.flow.loadDemo(); // a second load opens the example again, it does not reseal it
  const { entries, chain, jobs } = p.flow.getState().data;
  assert.equal(jobs.length, 2);
  assert.equal(checkEntries(entries, chain).ok, true);
  assert.equal((await p.flow.verify())!.ok, true);
});
