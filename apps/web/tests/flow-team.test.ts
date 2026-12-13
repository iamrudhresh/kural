import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyConfig } from '@kural/team';
import type { SyncPayload } from '@kural/team';
import { createApp } from '../../api/src/app.ts';
import { memoryStore } from '../../api/src/store.ts';
import { createPlatform } from '../src/lib/flow/platform.ts';
import { memoryKV } from '../src/lib/flow/store.ts';
import { applyTeam, configOf, settingsKey } from '../src/lib/flow/team.ts';

// The shop skills are optional add-ons now (only the wage witness is on for a new phone).
// These tests cover them, so each test phone has them switched on.
const SHOP = ['khata', 'sale-bill', 'gst-invoice', 'wage-witness', 'any-form'];
function shopKV() {
  const kv = memoryKV();
  kv.setItem('flow.v1', JSON.stringify({ installed: SHOP }));
  return kv;
}

const NOW = new Date(2026, 11, 13, 10).getTime();

function phone() {
  const p = createPlatform({ kv: shopKV(), now: () => NOW });
  p.setProfile({ readbackLang: 'en', codeMix: false });
  return p;
}

const payload = (patch: Partial<SyncPayload['config']>, version = 2): SyncPayload => ({
  team: { id: 't1', name: 'Anbu Stores', createdAt: '' },
  member: { id: 'm2', teamId: 't1', name: 'Kavi', role: 'staff', joinedAt: '' },
  config: { ...emptyConfig(), ...patch },
  version, updatedAt: '',
});

test('team on the phone: pulled settings change skills, apps and instructions, never the books', () => {
  const p = phone();
  p.say('Murugan took rice, 340 rupees'); p.say('yes');
  const before = p.getState().data;
  const after = applyTeam(before, payload({
    skills: { 'spoken-quiz': true, khata: true, 'any-form': false },
    connectors: { upi: { on: true, vpa: 'anbustores@okaxis' }, 'whatsapp-share': { on: false } },
    profile: { ...emptyConfig().profile, business: 'Anbu Stores', readbackLang: 'ta' },
  }), 'https://api.example', 'flw_x', NOW);
  assert.ok(after.installed.includes('spoken-quiz') && !after.installed.includes('any-form'));
  assert.equal(after.connections.upi.vpa, 'anbustores@okaxis');
  assert.ok(!after.connections['whatsapp-share'], 'an app the team turned off is off');
  assert.equal(after.profile.readbackLang, 'ta');
  assert.deepEqual(after.khata, before.khata, 'the khata is untouched');
  assert.deepEqual(after.activity, before.activity);
  assert.equal(after.team?.role, 'staff');
  assert.equal(after.team?.version, 2);
});

test('team on the phone: an owner\'s settings round-trip through the team shape unchanged', () => {
  const p = phone();
  p.connect('upi', { vpa: 'selvi@okicici' });
  p.uninstall('any-form');
  const data = p.getState().data;
  const cfg = configOf(data);
  assert.equal(cfg.skills['any-form'], false);
  assert.deepEqual(cfg.connectors.upi, { on: true, vpa: 'selvi@okicici' });
  const back = applyTeam(data, payload({ ...cfg, webhooks: [] }, 1), 'https://api.example', 'flw_x', NOW);
  assert.equal(settingsKey(back), settingsKey(data));
});

test('team on the phone: a team webhook gets the confirmed entry from its skills only', () => {
  const p = phone();
  p.applyTeam(payload({ webhooks: [{ id: 'hook-1', name: 'Order board', url: 'https://hooks.example.com/x', skills: ['sale-bill'] }] }), 'https://api.example', 'flw_x');
  p.say('Sold 5 kg sugar, 380 rupees, GPay');
  const bill = p.say('yes');
  const hook = bill?.effects.find((e) => e.type === 'post' && e.app === 'webhook');
  assert.ok(hook && hook.type === 'post' && hook.name === 'Order board' && hook.row.amount === 380);
  p.say('Murugan took rice, 340 rupees');
  const khata = p.say('yes');
  assert.ok(!khata?.effects.some((e) => e.type === 'post' && e.app === 'webhook'), 'khata is not sent to a bill-only webhook');
  p.leaveTeam();
  assert.equal(p.getState().data.team, undefined);
  assert.deepEqual(p.getState().data.webhooks, []);
  assert.equal(p.getState().data.bills.length, 1, 'leaving keeps the books');
});

test('team end to end: an owner phone creates the team, a staff phone joins and gets the owner\'s UPI ID', async () => {
  const server = createApp(memoryStore(), { origins: [] }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const api = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const { teamApi } = await import('../src/lib/flow/team.ts');
  try {
    const owner = phone();
    owner.connect('upi', { vpa: 'anbustores@okaxis' });
    const created = await teamApi(api).create('Anbu Stores', 'Anbu', configOf(owner.getState().data));
    owner.applyTeam(created, api, created.token);
    const { code } = await teamApi(api).invite(created.token, 'staff');

    const staff = phone();
    const joined = await teamApi(api).join(code, 'Kavi');
    staff.applyTeam(joined, api, joined.token);
    assert.equal(staff.getState().data.connections.upi?.vpa, 'anbustores@okaxis');
    assert.equal(staff.getState().data.team?.teamName, 'Anbu Stores');

    owner.connect('gmail');
    const pushed = await teamApi(api).push(created.token, owner.getState().data.team!.version, configOf(owner.getState().data));
    assert.equal(pushed.version, 2);
    staff.applyTeam(await teamApi(api).sync(joined.token), api, joined.token);
    assert.ok(staff.getState().data.connections.gmail, 'the owner\'s new app reaches the staff phone');
    await assert.rejects(teamApi(api).push(joined.token, 2, {}), /Only the shop owner/);
  } finally {
    server.close();
  }
});
