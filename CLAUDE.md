# Kural Saatchi

A voice-first wage record for daily-wage construction workers in Tamil Nadu. The worker speaks one
sentence a day in Tamil or Hindi, the app reads it back, saves on confirmation, and produces a
printable statement. No login, no database, no server-side copy of the record.

The claim the whole project defends: **the record belongs to the worker, and nobody else can rewrite
it — including us.** Most decisions below exist to keep that true.

## Commands

```bash
npm test          # every workspace's tests (packages/*, apps/api, apps/web) — 338 tests
npm run skills    # regenerate packages/skills/src/library.generated.ts after editing a .skill.md
npm run typecheck # packages, then each workspace's own tsc
npm run build     # next build of apps/web
npm run dev       # next dev of apps/web
npm run accuracy  # parser accuracy against apps/web/eval/testset.json (34 cases)
npm run dev:api   # team API on :4000 (apps/api/.env holds DATABASE_URL; memory without it)
npm run dev:admin # admin panel on :3002
npm run migrate -w @kural/api   # apply apps/api/src/schema.sql to Neon
```

Run `npm test` and `npm run typecheck` before any commit. `npm run accuracy` too if you touched the
parser, the ledger or anything in `packages/`.

## Layout

```
apps/web/                 @kural/web — the app people use (Next.js 16). Paths below starting src/,
                          tests/ or eval/ are inside apps/web/.
src/app/                  Next.js 16 App Router pages and API routes
src/features/wage-record/ the voice flow: controller.ts (logic), use-flow.ts (React), components/
src/lib/                  browser- and server-side adapters: stt, sarvam, bhashini, store,
                          sealer, anchor, voice, demo
packages/core/            @kural/core  — parser, ledger arithmetic, i18n strings, types
packages/evidence/        @kural/evidence — canonical encoding, SHA-256, hash chain, device key,
                          DER codec, RFC 3161 timestamping
packages/skills/          @kural/skills — Flow skill files (library/*.skill.md), YAML subset, router,
                          extractor, read-back, khata maths. Pure, like core.
packages/team/            @kural/team — team settings type + cleanConfigPatch(), used by API, admin and phone
packages/brand/           @kural/brand — Simple Icons brand marks for connector logos
src/features/flow/, src/lib/flow/  /flow screens, on-phone store, connectors, team sync, API helpers
apps/api/                 @kural/api — Express team API on Neon (node runs the .ts directly; no build)
apps/admin/               @kural/admin — Next admin panel on :3002; talks only to apps/api
apps/extension/           Chrome side panel (plain JS, not type-checked)
tests/                    app-level tests (apps/web/tests)
eval/                     accuracy harness and the 34-case test set (apps/web/eval)
context/ (outside repo)   private research notes — see ../context/README.md
```

## Things that will bite you

**Workspaces are npm, not pnpm or yarn.** The repo has `package-lock.json` and a live Vercel deploy
that depends on it. Do not switch package managers.

**`packages/` runs in TypeScript strip-only mode.** Node 22.18+ strips types natively, so the
packages export `.ts` source directly with no build step (`exports: "./src/index.ts"`,
`allowImportingTsExtensions`). Strip-only mode **rejects** anything that needs code emitted:

- no parameter properties (`constructor(readonly x: T)`) — assign the field explicitly
- no `enum`, no `namespace`, no decorators
- `import type` where you only need the type

This is not a style preference; the code will not run. `engines.node` is `>=22.18` for this reason.

**The app lives in `apps/web/` (moved 12 Dec 2026), and Vercel needs telling.** Root Directory is a
project setting with no in-repo equivalent. The `flow-*` Vercel projects deployed from this branch set
it; the original `kural-saatchi` project still builds from the root and **will fail** if this branch
reaches `main` and is deployed before its Root Directory is changed to `apps/web`.

**`Dockerfile` must `COPY packages ./packages` and `COPY apps ./apps` before `npm ci`.** npm workspaces need every
manifest present to resolve, so copying only `package*.json` fails.

**Nothing in the money path may need a network call or a model.** The parser is rule-based on
purpose: `packages/core/src/parser.ts`. The LLM fallback (`src/lib/llm.ts`, Sarvam sarvam-105b
on the same key, from 13 Dec 2026) runs only when the rules are unsure; `understand.ts` keeps an AI amount
only if that number was spoken, and the read-back plus yes still gates every save.

**`packages/core` must stay free of `window`, `process`, `fetch` and `crypto`.** It imports two
*types* from `@kural/evidence` (which strips to nothing, so the dependency edge stays acyclic).
Anything needing a platform API belongs in `src/lib/`.

## Flow skills (finale build, branch feat/flow-skills)

- **A skill never sets money from a model.** Amounts, dates, quantities and phones come from
  `packages/skills/src/extract.ts` rules. An AI step, if ever added, may fill words only.
- **Nothing is written before the read-back and yes.** `commit()` in `src/lib/flow/actions.ts` throws
  on anything but a `ready` turn. The page-form skill fills a form and keeps **no copy**.
- **Only headers route.** `route()` reads frontmatter; `runTurn()` loads one body. Do not load bodies
  in UI lists (the hub's "try one" sentences are hard-coded for this reason).
- **The wage skill hands over, it does not save.** It opens `/?say=...`, and Kural Saatchi reads it
  back again and seals it after its own yes. Do not add a path that writes a wage entry from Flow.
- After editing a `.skill.md`, run `npm run skills`; a test fails if the bundle is stale. Skill files
  are LF-only (`.gitattributes`) because their SHA-256 is shown to users.
- **Computed fields are rules in code, not formulas in skill files.** `from: computed` + `rule: gst.total`
  points at `RULES` in `packages/skills/src/gst.ts`; they run only once nothing is missing, and the bill
  saves the values that were read back. Do not add an expression language to skill files.
- **An app connector acts only if the skill names it AND the user connected it** (`connected` in
  `runTurn`). Every connector only opens a link, shows a QR or downloads a file for the user to send,
  except Google Sheets, which posts the confirmed row to the user's own Apps Script. UPI cannot move
  money; never add a path that does. Brand marks are Simple Icons (CC0); UPI and Tally have no public
  mark, so they get a plain wordmark tile, not a look-alike logo.
- `apps/extension/page-form.js` mirrors `src/lib/flow/dom-form.ts`; change both together.
- API routes under `src/app/api/flow/` import with relative `.ts` paths so `node --test` can load them.

## Teams, the API and the admin panel

- **Settings sync; the books never do.** `apps/api/src/schema.sql` has no table or column for an
  entry, amount, customer or what was said, and a test fails if the schema mentions them. Usage is a
  count per skill per member per day. Do not add a route or column that carries an entry.
- **One validator.** Every team setting goes through `cleanConfigPatch()` in `@kural/team`, on the API.
  The admin panel and the phone never write settings any other way.
- **Device tokens, not identity.** `flw_` tokens are shown once and stored as SHA-256. Owner-only routes
  check the role. The admin key reaches the admin panel in the URL fragment, never in a query string.
- **Optimistic versions.** `PUT /v1/config` needs the version last pulled and returns 409 if it moved;
  the phone then pulls. `team-sync.ts` treats settings that arrived from the team (new token or
  version) as already synced, so it does not push them back.
- New apps go in `apps/*`; the Dockerfile copies `apps` before `npm ci`, and `.dockerignore` excludes
  `**/.env*`. A package test that needs app code imports it from `apps/web/src/` (see evidence's
  anchor-policy test). Neon tests: `npm run test:neon -w @kural/api`
  (adds test teams to that database; use a Neon branch).

## The evidence layer

`packages/evidence/` is the differentiator, and it is easy to break without noticing. Five
invariants:

**Signing keys are generated non-extractable.** `device-key.ts` uses ECDSA P-256 with
`extractable: false`, and persists the `CryptoKey` itself in IndexedDB by structured clone. The
browser will not export the private key to the user, to us, or to anyone — which is the entire
reason we can say we cannot forge a worker's record. **Never** add an export path, a backup of the
private key, or a server-side signing fallback. P-256 rather than Ed25519 only because Ed25519
reached Chrome in 137.

**Verification advances on the stored hash, not the recomputed one.** In `chain.ts`:

```ts
expectedPrev = record.hash;
```

That one line is why an altered record is *located* rather than invalidating every record after it.
If you "fix" it to use the recomputed digest, the tamper demo turns 23 red rows instead of 1.

**An intact record carries an empty `problems` array, and `[]` is truthy.** Any UI that asks "does
this record have problems?" must check `.length > 0`. This has already shipped as a bug once.

**`canonicalise()` is a deliberate subset of JSON canonicalisation, not RFC 8785.** Sorted keys,
`undefined` dropped, non-finite numbers refused. It only has to be stable, not standard — but if you
change it, every previously sealed record stops verifying.

**The agreed rate must be sealed, and the seal must be read back.** Every rupee on the statement is
`days x job.rate`, so the rate has more leverage over the total than anything else. Until 8 Dec 2026
it lived only in localStorage: editing it there rewrote every wage and the total while the panel
still read "seal intact", because the chain covered the entries and never covered the terms they
were priced at. Two halves fix it and **both are required**:

- `controller.ts` seals a `type: 'job'` record as **seq 0**, before any entry. The demo loader does
  the same. If a rate-edit path is ever added it must **append** another job record - never edit a
  sealed one, whose hash cannot change without breaking every link after it.
- `checkJobTerms()` in `packages/core/src/terms.ts` compares the live job with the last sealed
  record, and `SealPanel` gives a mismatch **equal standing with the chain verdict**: it overrides
  the headline, because "Seal intact" above a rewritten rate is the exact lie this guards against.

A sealed record nobody reads back is decoration. Do not remove the comparison and keep the seal.

**The entries are read back too.** `checkEntries()` compares each live entry with its sealed record;
until 10 Dec 2026 an edited day or advance changed the total while the panel read "seal intact".
Anything that changes an entry's money, date or status must append a sealed record (see
`withdraw()` in the controller). Never just edit the stored entry.

**A countersignature is not an attestation.** `countersign.ts` is signed by a key on the signer's own
phone (maistry or witness); `attest.ts` is signed by our server. Keep them separate in the chain and
in the wording.

**There is exactly one key the server holds, and it is the exception that proves the rule.**
`src/lib/server-key.ts` signs maistry phone attestations, because only a server can say "the holder
of this number entered the code we sent". We could forge one of those. We could not forge a wage
record. Keep the two apart: separate chain record, separate key, and UI copy that says which is
which. Do not reuse this key to sign anything a worker's device could have signed instead.

The key and `OTP_SECRET` are required configuration, never generated at startup. A per-instance key
would reject correct codes and orphan yesterday's attestations while looking like broken crypto.

## What we do not claim

Be careful with wording in UI copy, the README and the About page. These distinctions are load-bearing:

- The RFC 3161 timestamp is **verifiable, not verified**. We check the response answers our request;
  we do not validate the TSA's certificate chain. The UI says so and offers the `openssl` command.
- The maistry's **voice** is sealed into the chain. A phone binding exists since 8 Dec, but see the
  last bullet: it binds a number, not a person, and it is optional — most records will not have one.
- The app prints an **unsigned draft** of the BSA 2023 s.63(4) certificate with the hashes filled in. Until people complete and sign it there is **no certificate**: a well-evidenced record, not an exhibit.
- Speech-recognition accuracy (WER/CER) has **not been measured on real audio**. The 100% figure is
  field accuracy on reference text — the parser, not the microphone.
- A countersignature shows a **second device** agreed or refused, not who held it.
- The maistry attestation binds a **phone number, not a person**, and is signed by **our** key.
  Never describe it as proof of identity, and never let it render as the same kind of tick as the
  worker's own signature.

## Conventions

- TypeScript strict. No `any` without a comment saying why.
- Comments explain *why*, especially where a line looks wrong but is deliberate (see `chain.ts`).
- Commit subjects are a plain sentence about what changed for the user, not a conventional-commit
  prefix: "Seal and sign every record the app saves".
- Secrets live in `.env.local` (app, harness) and `.env` (standalone scripts); both are git-ignored.
  `.env.example` documents keys and holds no real values.
- UI strings are bilingual Tamil + English and live in `packages/core/src/i18n.ts`.
