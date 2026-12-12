# Kural Saatchi · குரல் சாட்சி

**A spoken record of what two people agreed.**
Build for Bharat 2026 (Scaler × Wispr Flow) · Small business and livelihoods

India's informal economy runs on spoken promises, and the person without paper loses the
argument. On construction sites the daily wage is agreed by word of mouth; at settlement the
maistry (labour contractor) pays for fewer days or a lower rate, and the worker has no proof.

Kural Saatchi ("voice witness") lets the worker build that proof by speaking one sentence a day,
in Tamil or Hindi, mixed with English as people really talk. The maistry confirms the rate in
his own voice on the same phone, so the record is not one person's word. Wages are the first
use case; the same engine fits shop credit, farm sales and domestic work, where the shape of the
problem is identical.

Figures used on the site and in the deck are sourced in
[docs/research/india-wage-evidence.md](docs/research/india-wage-evidence.md), which also lists
the widely repeated numbers that do not survive checking.

See **/about** (http://localhost:3000/about) for a visual walkthrough.

## Flow for Business (finale build)

Kural Saatchi is now skill #1 of a wider layer: **Flow for Business**, at **/flow**.
Wispr Flow turns speech into words; Flow turns the words into work. A kirana owner says one
sentence and the right *skill* fills the khata, the bill or the form, reads it back the way the
owner speaks, and writes it only after a yes.

Five connected layers, each visible on screen for every sentence:

| Layer | What it is | Where |
|---|---|---|
| **Channels** | where words arrive: this app (dictate with Wispr Flow, or the mic), the Chrome side panel | `/flow`, `apps/extension/` |
| **Instructions** | how read-backs speak to you: language, code-mix, respect, length, names | `/flow/profile` |
| **Skills** | one Markdown file per task; only headers are read to choose, the body loads when chosen | `packages/skills/library/*.skill.md`, `/flow/store` |
| **Connectors** | where a confirmed entry goes. Built in: khata, bills, form filler, Kural Saatchi's seal. Apps the user connects on `/flow/connectors`: WhatsApp, UPI (scan-to-pay QR), Google Sheets (a row via the user's own Apps Script), Google Calendar, Gmail, Tally (sales-voucher XML), Excel/CSV | `apps/web/src/lib/flow/actions.ts`, `packages/skills/src/connect.ts` |
| **Proof** | nothing is saved before the read-back and yes; wages are also sealed by Kural Saatchi | everywhere |

Eight skills ship: `khata`, `sale-bill`, `gst-invoice` and `wage-witness` (small business, the deep
track), plus one prototype each for civic, health, education and any open form. Every skill carries its
own examples, and `npm test` runs them. Money, dates and phone numbers are read by rules; no model may set them.

`gst-invoice` works out tax with a code-reviewed rule (`packages/skills/src/gst.ts`), declared in the
skill file as computed fields (`from: computed`, `rule: gst.total`). It handles the post-September-2025
slabs (0, 3, 5, 18, 40%), prices including or plus GST, and CGST + SGST or IGST, exact to the paisa.
Invoices are numbered per financial year, and the shop's GSTIN (set in Instructions) is printed only if
its check character is right. HSN codes, place of supply and the buyer's GSTIN are not handled yet.

- `GET /api/flow/skills` lists skill headers with SHA-256 digests; `GET /api/flow/skills/:id` returns one
  body; `POST /api/flow/turn` runs one stateless turn. Nothing is stored on the server.
- Write a skill: copy a file in `packages/skills/library/`, run `npm run skills`, then `npm test`.
- Skill Studio (`/flow/studio`): write a skill on the phone; it is checked as you type and installs only when its examples pass.
- Chrome side panel: see [apps/extension/README.md](apps/extension/README.md).

### Teams and the admin panel

A shop can run Flow on the counter computer and on every staff phone with the same skills,
connectors and instructions. **Settings sync through the cloud; the books do not.** The khata,
bills, invoices, customers and what was said stay on each device, and the database has no
table that could hold them.

```
apps/api/      @kural/api   Express team API on Neon Postgres: teams, invites, settings, usage counts
apps/admin/    @kural/admin Next admin panel: members, skills, connectors, custom connectors, instructions, usage
packages/team/ @kural/team  the team settings type and the one validator the API, admin and phone all use
packages/brand/@kural/brand brand marks shared by the app and the admin panel
```

Live (deployed from `feat/flow-skills`, 12 Dec 2026):

| | URL | Vercel project, root directory |
|---|---|---|
| App | https://flow-for-business.vercel.app/flow | `flow-for-business`, `apps/web` |
| Admin panel | https://flow-for-business-admin.vercel.app | `flow-for-business-admin`, `apps/admin` |
| Team API | https://flow-for-business-api.vercel.app/health | `flow-for-business-api`, `apps/api` (Neon, Singapore) |

All three are connected to this GitHub repo with **`feat/flow-skills` as their production branch**:
a push there redeploys whichever apps it changed (Vercel skips an app whose folder and packages did
not change). Other branches get private preview builds. `main` deploys nothing here. To deploy by hand
instead, run from the repo root (never from inside `apps/`, or the shared packages are left out):
`VERCEL_ORG_ID=<team> VERCEL_PROJECT_ID=<project> vercel deploy --prod --yes`. The API bundles itself
with esbuild into one function (`apps/api/scripts/vercel-build.ts`) because Vercel cannot load our
TypeScript-source packages directly.

Run it locally:

```bash
cp apps/api/.env.example apps/api/.env      # paste a Neon DATABASE_URL; without it, teams live in memory
npm run migrate -w @kural/api               # creates the five tables (safe to repeat)
npm run dev:api                             # http://localhost:4000
npm run dev                                 # the app, http://localhost:3000/flow/team
npm run dev:admin                           # the admin panel, http://localhost:3002
```

On the owner's phone: Team → Start a team → New invite code. On a staff phone: Team → Join, type the
code. Open admin panel signs in with the owner's admin key, carried in the URL fragment so it never
reaches a server log. Devices are authenticated by a random token whose SHA-256 is all the API keeps;
it proves a device was let in, not who is holding it.

## Run it

```bash
docker compose up --build
```

Open **http://localhost:3000** in Chrome. No API keys and no `.env` file are needed.

Without Docker (Node 22.18 or newer):

```bash
npm install
npm run build && npm start
```

Run the tests: `npm test`. Check types: `npm run typecheck`.

> With `SARVAM_API_KEY` set, speech is transcribed by Sarvam AI (Tamil `ta-IN`, Hindi `hi-IN`) and Chrome's
> built-in recognition is the backup; without it, Chrome alone is used. Chrome is needed either way.
> The microphone works on `localhost` or HTTPS. In other browsers, use **Type instead**:
> everything else works the same.

## Try it in 1 minute

1. Choose **தமிழ்** or **हिंदी**.
2. Press **Load demo**. This adds maistry Murugan at ₹800/day: 19 days worked, ₹4,000 advance, **₹11,200 due**.
3. Tap the mic and say: *"Innikku full day velai, rendu mani neram overtime, 200 advance vaanginen"*
   (or type it). The app reads it back: *"Today full day, 2 hours overtime, ₹200 advance. Right?"*
4. Say **"aama"** / **"haan"** or press **Yes**. The due becomes **₹12,000**.
5. Ask *"Murugan evvalavu baaki?"* and it answers aloud.
6. Say *"en kanakku kudu"* / *"mera hisaab do"*, or press **Statement**, for a printable
   day-by-day wage statement in Tamil and English. Days you speak carry their recording; the example days have none.

## The voice flow

| Worker says | App does |
|---|---|
| "New work. Maistry Murugan, Avinashi Road site, 800 rupees a day" | Reads it back, saves the job, then asks the maistry to say "yes, 800" into the phone. The clip is kept, and counts as confirmation only if its words state that rate. |
| "Full day today, two hours overtime, took 200 advance" | Reads back day, overtime and advance; saves after "yes". |
| "Murugan gave me 5000" | Records a payment. |
| "How much does Murugan owe me?" | Speaks days, earned, received, due. |
| "Give my account" | Opens the statement and reads the totals. |
| "Delete the last entry" | Asks to confirm, then marks it *replaced*. Nothing is ever erased. |

Any older entry can also be marked wrong on the statement. It is kept and listed as such.

## The maistry, on their own phone

- **Sign or refuse:** the worker shows a QR code. The maistry opens it with their phone camera, sees the wage, and answers yes or no. Their phone signs the answer with its own key and shows a QR that the worker scans. A refusal is kept with the same standing as a yes.
- **Witness:** a co-worker can sign the same way, on a third phone.
- This shows that a second device answered, not who was holding it. The signer's phone needs to load the page once over the internet.

## When things go wrong

- **Noise / nothing heard:** "Hold the phone close and say it again." The audio is still kept, marked *to check*.
- **Two failures in a row:** big buttons appear (Full day / Half day / No work), an overtime stepper and a number pad, pre-filled with whatever was heard.
- **Wrong read-back:** say "illa" / "nahi". Two "no"s open the buttons.
- **Spoken language:** choose Tamil, Tanglish (Tamil-English), Hindi, Hinglish (Hindi-English), or English independently of the screen language. Tanglish and Hinglish request Sarvam's code-mix mode when Sarvam is configured; browser recognition and other providers may behave differently. The app reads interpreted fields back and only saves after confirmation.
- **Parser coverage is not speech accuracy:** the reference-text evaluation checks extraction from prepared sentences. It does not measure microphone or speech-recognition accuracy. To measure real audio, record cases under `apps/web/eval/recordings/` and run `npm run accuracy -- --audio`; get consent before recording people.
- **Mixed language:** Tamil script, romanised Tamil, Devanagari, romanised Hindi and English can occur in parser inputs. Number words like *irunooru*, *இருநூறு*, *do sau* and *two hundred* are covered by parser examples; the spoken result still needs read-back confirmation.
- **Misheard names:** "Murukan" is matched to the saved "Murugan" by sound, and the app asks "Murugan, right?"
- **Odd values:** a rate outside ₹300–2,000, overtime over 6 hours, or an advance bigger than the amount due is flagged in the read-back.
- **No Tamil/Hindi voice installed:** every reply is also shown as large text.

## Keeping and checking the record

- Every record is signed on the phone with a key the browser will not export, chained with SHA-256, and dated by an RFC 3161 timestamp authority (verifiable, not verified by us).
- The check compares every entry and the daily rate on screen with what was signed, so an edited, deleted or hidden day is reported.
- **Save a copy** on the statement writes the record and recordings to a file; **/verify** checks that file on any device. The signing key cannot be copied.
- **Restore a saved copy** brings it onto a new phone, if it still matches its seal. The new phone signs with its own key. A file rebuilt from scratch would also match itself, so compare it with the seal printed on an earlier statement.
- The statement prints a QR of its latest seal, so a copy can later be matched to the paper.
- **No internet:** the app opens, shows the record and reads typed sentences. Speaking needs a connection.
- **Section 63 draft** lays out the certificate form of the Bharatiya Sakshya Adhiniyam 2023 with the hashes filled in. It is a draft for people to complete and sign, and untested in court.

## How it is built

Next.js (App Router), React, TypeScript, Tailwind CSS and shadcn/ui.

A monorepo of npm workspaces: what people open lives in `apps/`, shared code in `packages/`.

```
apps/web/        the app people use (Next.js): Kural Saatchi at /, Flow for Business at /flow
  src/app/                 pages (/, /about, /sign, /verify, /flow/*) and API routes (parse, transcribe, timestamp, otp, config, health, flow/*)
  src/features/            the wage voice flow, and the Flow screens, connectors and team sync
  src/lib/                 speech, storage, sealing, saved copies and server adapters
  tests/, eval/            app tests; the accuracy harness and its 34 cases
apps/admin/      the admin panel (Next.js) for a shop's owner
apps/api/        the team API (Express on Neon Postgres): settings and counts, never entries
apps/extension/  the Chrome side panel (plain JavaScript, no build)
packages/core/   Tamil/Hindi/English parser (no AI key needed), wage maths, strings
packages/evidence/ hashing, signing, hash chain, timestamps
packages/skills/ skill files, YAML subset, router, extractor, read-back, khata maths
packages/team/   team settings and the one validator every app uses
packages/brand/  connector logos shared by the app and the admin panel
```

Run everything from the repo root: `npm test`, `npm run typecheck`, `npm run dev` (app),
`npm run dev:admin`, `npm run dev:api`.

- **Wages:** earned = days × rate + overtime hours × rate/8. Due = earned − received.
- **Privacy:** records and recordings are saved on the worker's phone, with no login and no server database. Speech is turned into text by Sarvam AI, an Indian speech service, with Chrome's online recognition as the backup, so the sound of what is said leaves the phone for that step. This app's server does not save it.
- **Optional AI:** set `LLM_API_KEY` (any OpenAI-compatible API) and sentences the parser can't read are sent to the model. Without it, the app shows "AI key not set · built-in parser" and works normally.

## Limits of this prototype

- Speech recognition needs an internet connection and Chrome, and its accuracy has not been measured on real site audio; the planned version adds a phone-call (IVR) line for keypad phones and Odia/Bengali support.
- Location is recorded only if the worker allows it.
