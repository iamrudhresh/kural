// With no network the sentence must still be read, by the same rules.
import assert from 'node:assert';
import test from 'node:test';
import { understandWith } from '../src/lib/parse-client.ts';
import { understand } from '../src/lib/understand.ts';

const body = { text: 'innikku full day velai, 200 advance vaanginen', lang: 'ta', job: { rate: 800 }, due: 1000 };

test('an unreachable or failing server falls back to the rules on the phone', async () => {
  const expected = await understand(body);
  const dead = [
    async () => { throw new TypeError('Failed to fetch'); },
    async () => new Response('oops', { status: 502 }),
    async () => new Response('<html>captive portal</html>', { status: 200 }),
  ];
  for (const send of dead) assert.deepEqual(await understandWith(send as typeof fetch)(body), expected);
});

test('the server answer is used when there is one', async () => {
  const answer = { intent: 'balance', engine: 'ai', warnings: [] };
  const send = (async () => Response.json(answer)) as unknown as typeof fetch;
  assert.deepEqual(await understandWith(send)(body), answer);
});
