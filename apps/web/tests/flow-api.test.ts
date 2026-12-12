import assert from 'node:assert';
import test from 'node:test';
import { GET as list, OPTIONS } from '../src/app/api/flow/skills/route.ts';
import { GET as one } from '../src/app/api/flow/skills/[id]/route.ts';
import { POST as turn } from '../src/app/api/flow/turn/route.ts';

const post = (body: unknown) =>
  turn(new Request('http://x/api/flow/turn', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }));

test('api: the catalogue lists headers, digests, connectors and channels, open to other origins', async () => {
  const res = list();
  assert.strictEqual(res.headers.get('access-control-allow-origin'), '*');
  const body = await res.json();
  assert.ok(body.skills.length >= 7);
  assert.ok(body.skills.every((s: { sha256: string }) => /^[0-9a-f]{64}$/.test(s.sha256)));
  assert.ok(!('fields' in body.skills[0]), 'level 1 carries no bodies');
  assert.ok(body.connectors.some((c: { id: string }) => c.id === 'fill-form'));
  assert.strictEqual(OPTIONS().status, 204);
});

test('api: one skill body on request; unknown ids are 404', async () => {
  const ok = await one(new Request('http://x'), { params: Promise.resolve({ id: 'khata' }) });
  const body = await ok.json();
  assert.strictEqual(body.skill.meta.id, 'khata');
  assert.match(body.text, /```yaml fields/);
  const missing = await one(new Request('http://x'), { params: Promise.resolve({ id: 'nope' }) });
  assert.strictEqual(missing.status, 404);
});

test('api: a turn fills an open form from the side panel', async () => {
  const res = await post({
    text: 'name Kannan, mobile 98412 34567',
    channel: 'side-panel',
    url: 'https://example.org/pension/apply',
    pageFields: [{ ref: '#n', label: 'Name', kind: 'text' }, { ref: '#m', label: 'Mobile', kind: 'tel' }],
    profile: { readbackLang: 'en' },
  });
  const body = await res.json();
  assert.strictEqual(body.skill.id, 'any-form');
  assert.deepStrictEqual(body.values, { f0: 'Kannan', f1: '9841234567' });
  assert.strictEqual(body.trace[0].title, 'Chrome side panel');
});

test('api: replies, bad JSON, empty text and oversized bodies', async () => {
  assert.deepStrictEqual(await (await post({ text: 'seri', reply: true })).json(), { answer: 'yes' });
  assert.strictEqual((await post('{bad')).status, 400);
  assert.strictEqual((await post({ text: '  ' })).status, 400);
  assert.strictEqual((await post({ text: 'x'.repeat(40000) })).status, 413);
});

test('api: only installed skills are used', async () => {
  const body = await (await post({ text: 'No water in ward 12', installed: ['khata'] })).json();
  assert.notStrictEqual(body.skill?.id, 'civic-grievance');
  const with_ = await (await post({ text: 'No water in ward 12', installed: ['khata', 'civic-grievance'], profile: { readbackLang: 'en' } })).json();
  assert.strictEqual(with_.skill.id, 'civic-grievance');
});
