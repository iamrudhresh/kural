import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STUDIO_TEMPLATE } from '@kural/skills';
import { cleanConfigPatch, cleanProfile, emptyConfig, inviteCode, normaliseCode, validWebhookUrl } from '../src/index.ts';

const NOW = new Date(2026, 11, 13, 10);

test('team config: skills, connectors and profile are checked; parts left out keep their value', () => {
  const base = emptyConfig();
  const r = cleanConfigPatch({ skills: { khata: true, 'spoken-quiz': false }, connectors: { upi: { on: true, vpa: 'anbustores@okaxis' }, gmail: { on: false } } }, base, NOW);
  assert.ok(r.ok);
  assert.deepEqual(r.config.skills, { khata: true, 'spoken-quiz': false });
  assert.deepEqual(r.config.connectors.upi, { on: true, vpa: 'anbustores@okaxis' });
  const r2 = cleanConfigPatch({ profile: { business: 'Anbu Stores', readbackLang: 'ta', extra: 'dropped' } }, r.config, NOW);
  assert.ok(r2.ok);
  assert.deepEqual(r2.config.skills, r.config.skills, 'skills untouched by a profile change');
  assert.equal(r2.config.profile.business, 'Anbu Stores');
  assert.equal((r2.config.profile as unknown as Record<string, unknown>).extra, undefined);
});

test('team config: refuses what a phone could not use', () => {
  const base = emptyConfig();
  const bad: [unknown, RegExp][] = [
    [{ skills: { nope: true } }, /no skill called "nope"/],
    [{ connectors: { ledger: { on: true } } }, /not an app connector/],
    [{ connectors: { upi: { on: true, vpa: 'nine' } } }, /UPI ID/],
    [{ connectors: { 'google-sheets': { on: true, url: 'https://evil.example/exec' } } }, /ends in \/exec/],
    [{ webhooks: [{ name: 'Ledger', url: 'http://example.com/hook', skills: ['khata'] }] }, /public https/],
    [{ webhooks: [{ name: 'Ledger', url: 'https://192.168.1.5/hook', skills: ['khata'] }] }, /public https/],
    [{ webhooks: [{ name: 'Ledger', url: 'https://hooks.example.com/x', skills: [] }] }, /at least one skill/],
    [{ customSkills: ['not a skill'] }, /problem/],
    [[], /object/],
  ];
  for (const [patch, why] of bad) {
    const r = cleanConfigPatch(patch, base, NOW);
    assert.ok(!r.ok, JSON.stringify(patch));
    assert.match(r.error, why);
  }
});

test('team config: a published custom skill can be switched on and sent to a webhook, and goes away cleanly', () => {
  const text = STUDIO_TEMPLATE;
  const r = cleanConfigPatch({
    customSkills: [text],
    skills: { 'tailor-order': true },
    webhooks: [{ name: 'Order board', url: 'https://hooks.example.com/orders', skills: ['tailor-order', 'khata'] }],
  }, emptyConfig(), NOW);
  assert.ok(r.ok, r.ok ? '' : r.error);
  assert.equal(r.config.webhooks[0].id, 'hook-1');
  const removed = cleanConfigPatch({ customSkills: [] }, r.config, NOW);
  assert.ok(removed.ok);
  assert.deepEqual(removed.config.skills, {}, 'a removed custom skill does not stay switched on');
  const dup = cleanConfigPatch({ customSkills: [text.replace(/^id: .*$/m, 'id: khata')] }, emptyConfig(), NOW);
  assert.ok(!dup.ok && /built-in skill/.test(dup.error));
});

test('team: invite codes are readable aloud, and typed codes are normalised', () => {
  const code = inviteCode((n) => new Uint8Array(n).map((_, i) => i * 37));
  assert.match(code, /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  assert.equal(normaliseCode(' abcd efgh '), 'ABCD-EFGH');
  assert.equal(normaliseCode('abc'), '');
  assert.ok(validWebhookUrl('https://hooks.zapier.com/hooks/catch/1/abc'));
  assert.ok(!validWebhookUrl('https://localhost/x') && !validWebhookUrl('https://user:pw@example.com/x'));
  assert.equal(cleanProfile({ names: ['  Murugan ', '', 5] }).names.join(','), 'Murugan');
});
