import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.ts';
import { neonStore } from '../src/neon-store.ts';
import { memoryStore, type Store } from '../src/store.ts';

// The same journey runs against memory always, and also against Neon under
// `npm run test:neon` in apps/api, which reads DATABASE_URL from apps/api/.env.
// It adds test teams to that database, so point it at a Neon branch, not production.
const stores: [string, () => Store][] = [['memory', memoryStore]];
if (process.env.npm_lifecycle_event === 'test:neon' && process.env.DATABASE_URL) stores.push(['neon', () => neonStore(process.env.DATABASE_URL!)]);

for (const [kind, make] of stores) {
  let base = '';
  let close = () => {};
  before(async () => {
    const server = createApp(make(), { origins: ['http://localhost:3002'] }).listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    close = () => server.close();
  });
  after(() => close());

  const call = async (method: string, path: string, body?: unknown, token?: string) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3002', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
  };

  test(`team API (${kind}): owner creates a team, invites staff, staff joins once and syncs`, async () => {
    const created = await call('POST', '/v1/teams', { name: 'Anbu Stores', ownerName: 'Anbu', config: { skills: { khata: true } } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.headers.get('access-control-allow-origin'), 'http://localhost:3002');
    const owner = created.body.token as string;
    assert.match(owner, /^flw_/);
    assert.equal(created.body.member.role, 'owner');
    assert.equal(created.body.config.profile.business, 'Anbu Stores');
    assert.deepEqual(created.body.config.skills, { khata: true });

    const inv = await call('POST', '/v1/invites', { role: 'staff' }, owner);
    assert.equal(inv.status, 201);
    const code = inv.body.code as string;
    assert.equal((await call('GET', '/v1/invites', undefined, owner)).body.invites.length, 1);

    const joined = await call('POST', '/v1/join', { code: code.toLowerCase().replace('-', ' '), name: 'Kavi' });
    assert.equal(joined.status, 201, JSON.stringify(joined.body));
    const staff = joined.body.token as string;
    assert.equal(joined.body.member.role, 'staff');
    assert.equal((await call('POST', '/v1/join', { code, name: 'Someone else' })).status, 404, 'a code works once');

    const s = await call('GET', '/v1/sync', undefined, staff);
    assert.equal(s.status, 200);
    assert.equal(s.body.team.name, 'Anbu Stores');
    assert.equal(s.body.version, 1);
  });

  test(`team API (${kind}): only the owner changes settings; stale versions and bad settings are refused`, async () => {
    const owner = (await call('POST', '/v1/teams', { name: 'Selvi Tailors', ownerName: 'Selvi' })).body.token;
    const code = (await call('POST', '/v1/invites', {}, owner)).body.code;
    const staff = (await call('POST', '/v1/join', { code, name: 'Ravi' })).body.token;

    assert.equal((await call('PUT', '/v1/config', { version: 1, patch: { skills: { khata: false } } }, staff)).status, 403);
    assert.equal((await call('POST', '/v1/invites', {}, staff)).status, 403);
    assert.equal((await call('GET', '/v1/sync', undefined, 'flw_' + 'x'.repeat(40))).status, 401);

    const bad = await call('PUT', '/v1/config', { version: 1, patch: { connectors: { upi: { on: true, vpa: 'nope' } } } }, owner);
    assert.equal(bad.status, 400);
    assert.match(bad.body.error, /UPI ID/);

    const ok = await call('PUT', '/v1/config', { version: 1, patch: { connectors: { upi: { on: true, vpa: 'selvi@okicici' } } } }, owner);
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(ok.body.version, 2);
    assert.equal((await call('PUT', '/v1/config', { version: 1, patch: { skills: {} } }, owner)).status, 409, 'stale version');

    const seen = await call('GET', '/v1/sync', undefined, staff);
    assert.deepEqual(seen.body.config.connectors.upi, { on: true, vpa: 'selvi@okicici' }, 'staff phone sees the change');
  });

  test(`team API (${kind}): usage is counted per person per skill, and members can be removed`, async () => {
    const owner = (await call('POST', '/v1/teams', { name: 'Kumar Hardware', ownerName: 'Kumar' })).body.token;
    const code = (await call('POST', '/v1/invites', {}, owner)).body.code;
    const j = (await call('POST', '/v1/join', { code, name: 'Mani' })).body;
    for (let i = 0; i < 3; i++) await call('POST', '/v1/usage', { skill: 'sale-bill' }, j.token);
    const last = await call('POST', '/v1/usage', { skill: 'khata' }, owner);
    assert.equal(last.body.count, 1);
    assert.equal((await call('POST', '/v1/usage', { skill: 'Bad Skill!' }, owner)).status, 400);

    const u = await call('GET', '/v1/usage?days=7', undefined, owner);
    const bills = u.body.rows.find((r: { skill: string }) => r.skill === 'sale-bill');
    assert.equal(bills.count, 3);
    assert.equal(bills.memberName, 'Mani');

    const members = (await call('GET', '/v1/members', undefined, owner)).body.members;
    assert.equal(members.length, 2);
    const me = members.find((m: { role: string }) => m.role === 'owner');
    assert.equal((await call('DELETE', `/v1/members/${me.id}`, undefined, owner)).status, 400, 'owner cannot remove themself');
    assert.equal((await call('DELETE', `/v1/members/${j.member.id}`, undefined, owner)).status, 204);
    assert.equal((await call('GET', '/v1/sync', undefined, j.token)).status, 401, 'a removed phone stops syncing');
  });
}

test('team API: the schema has nowhere to keep books', async () => {
  const { readFileSync } = await import('node:fs');
  const schema = readFileSync(new URL('../src/schema.sql', import.meta.url), 'utf8').toLowerCase().replace(/--.*$/gm, '');
  for (const word of ['amount', 'customer', 'khata', 'bill', 'heard', 'rupee']) assert.ok(!schema.includes(word), `schema mentions ${word}`);
});

test('neon store: an unreachable database is retried once, and the error still surfaces', async () => {
  // A host that cannot resolve: the request never leaves this machine.
  const store = neonStore('postgresql://u:p@no-such-host.invalid/db');
  const t0 = Date.now();
  await assert.rejects(store.team('x'));
  assert.ok(Date.now() - t0 >= 350, 'waited before the second try');
});
