# Flow side panel (Chrome)

A side panel that sits beside any web page with a form. Dictate into it with Wispr Flow; it reads the
boxes on the page, reads your answer back, and fills the boxes only after you press **Yes**. It never
presses Submit, never reads password or file boxes, and keeps nothing once the page is filled.

## Try it

1. `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → choose this `apps/extension/` folder.
2. Open any page with a form, for example `https://kural-saatchi.vercel.app/flow/demo-form` (or `http://localhost:3000/flow/demo-form`).
3. Click the toolbar icon. Say: *name Kannan Pillai, mobile 98412 34567, age 71, scheme old age pension*.
4. Hear the read-back, press **Yes, fill**, check the boxes, press the page's own Submit.

The server is set under **Settings**. Until this branch is merged and deployed, production has no `/api/flow`, so set it to
`http://localhost:3000` (run `npm run dev`). After deploy, the default `https://kural-saatchi.vercel.app` works.
It calls one stateless route, `POST /api/flow/turn`, which stores nothing.

`page-form.js` mirrors `apps/web/src/lib/flow/dom-form.ts`; change both together.
