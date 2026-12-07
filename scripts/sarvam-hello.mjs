// One working Sarvam API call. Nothing more.
//   node --env-file=.env scripts/sarvam-hello.mjs
// The key is read from the environment and never printed.

import { SarvamAIClient } from 'sarvamai';

const apiKey = process.env.SARVAM_API_KEY;
if (!apiKey) {
  console.error('SARVAM_API_KEY is not set. Put your key in .env, then run:');
  console.error('  node --env-file=.env scripts/sarvam-hello.mjs');
  process.exit(1);
}

const client = new SarvamAIClient({ apiSubscriptionKey: apiKey });

const response = await client.chat.completions({
  model: 'sarvam-105b-conversations',
  messages: [{ role: 'user', content: 'Say hello in Tamil and in Hindi, in one short line each.' }],
});

console.log(response.choices?.[0]?.message?.content ?? JSON.stringify(response, null, 2));
