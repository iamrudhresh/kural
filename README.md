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

## When things go wrong

- **Noise / nothing heard:** "Hold the phone close and say it again." The audio is still kept, marked *to check*.
- **Two failures in a row:** big buttons appear (Full day / Half day / No work), an overtime stepper and a number pad, pre-filled with whatever was heard.
- **Wrong read-back:** say "illa" / "nahi". Two "no"s open the buttons.
- **Mixed language:** Tamil script, romanised Tamil, Devanagari, romanised Hindi and English work in one sentence. Number words like *irunooru*, *இருநூறு*, *do sau* and *two hundred* all become 200.
- **Misheard names:** "Murukan" is matched to the saved "Murugan" by sound, and the app asks "Murugan, right?"
- **Odd values:** a rate outside ₹300–2,000, overtime over 6 hours, or an advance bigger than the amount due is flagged in the read-back.
- **No Tamil/Hindi voice installed:** every reply is also shown as large text.

## Keeping and checking the record

- Every record is signed on the phone with a key the browser will not export, chained with SHA-256, and dated by an RFC 3161 timestamp authority (verifiable, not verified by us).
- **Save a copy** on the statement writes the record and recordings to a file; **/verify** checks that file on any device. The signing key cannot be copied.
- **Section 63 draft** lays out the certificate form of the Bharatiya Sakshya Adhiniyam 2023 with the hashes filled in. It is a draft for people to complete and sign, and untested in court.

## How it is built

Next.js (App Router), React, TypeScript, Tailwind CSS and shadcn/ui.

```
src/app/                      pages (/, /about, /verify) and API routes (parse, transcribe, timestamp, otp, config, health)
src/features/wage-record/     the voice flow (controller.ts) and its screens
src/lib/                      speech, storage, sealing, saved copies and server adapters
packages/core/                Tamil/Hindi/English parser (no AI key needed), wage maths, strings
packages/evidence/            hashing, signing, hash chain, timestamps
tests/                        spoken sentences, wage maths, the voice flow, the seal
```

- **Wages:** earned = days × rate + overtime hours × rate/8. Due = earned − received.
- **Privacy:** records and recordings are saved on the worker's phone, with no login and no server database. Speech is turned into text by Sarvam AI, an Indian speech service, with Chrome's online recognition as the backup, so the sound of what is said leaves the phone for that step. This app's server does not save it.
- **Optional AI:** set `LLM_API_KEY` (any OpenAI-compatible API) and sentences the parser can't read are sent to the model. Without it, the app shows "AI key not set · built-in parser" and works normally.

## Limits of this prototype

- Speech recognition needs an internet connection and Chrome, and its accuracy has not been measured on real site audio; the planned version adds a phone-call (IVR) line for keypad phones and Odia/Bengali support.
- Location is recorded only if the worker allows it.
