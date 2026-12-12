// Bundles the API into one function using Vercel's Build Output API (v3).
// Our packages ship TypeScript source with no build step, which Vercel's own Node builder
// cannot load from a workspace, so we hand it a single plain-JavaScript file instead.
import { build } from 'esbuild';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = `${root}.vercel/output`;
const fn = `${out}/functions/index.func`;
rmSync(out, { recursive: true, force: true });
mkdirSync(fn, { recursive: true });

await build({
  entryPoints: [`${root}src/vercel.ts`],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  outfile: `${fn}/index.cjs`,
  logLevel: 'warning',
});

writeFileSync(`${fn}/.vc-config.json`, JSON.stringify({
  runtime: 'nodejs22.x',
  handler: 'index.cjs',
  launcherType: 'Nodejs',
  shouldAddHelpers: false,
  regions: ['sin1'],
}, null, 2));
writeFileSync(`${out}/config.json`, JSON.stringify({
  version: 3,
  routes: [{ src: '/(.*)', dest: '/index' }],
}, null, 2));
console.log('Built .vercel/output: one function, every path.');
