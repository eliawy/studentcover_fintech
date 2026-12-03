# StudentCover AI Adviser Implementation Plan (revised: builds on Elia's branch)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ground Elia's live adviser (Realtime voice call + follow-up chat) in StudentCover's rule code, extend it to the health-insurance questions and any student, and give the call a video-call look with a still adviser portrait and an active-speaker glow.

**Architecture:** The rule logic in `app/app.js` moves into a dependency-free `shared/rules.js`. A second shared file, `shared/adviser-tools.js`, defines the case, the tools and `runTool`, used by the browser (the Realtime call's function calls arrive over the WebRTC data channel) and by the server (the chat's tool loop). The call view measures the adviser's and the student's audio streams with an `AnalyserNode` and makes the speaking tile glow.

**Tech Stack:** Node ≥ 22.9 (built-in `http`, `fetch`, `node:test`; no dependencies), plain browser JS/CSS, OpenAI Realtime over WebRTC (existing), OpenAI Responses API with function tools, Web Audio.

**Spec:** `docs/superpowers/specs/2026-12-03-ai-adviser-design.md`

**Start:** `git checkout feature/live-ai-adviser` (Elia's branch). Tell Elia which files you are changing before you start, to avoid both editing `adviser.js` at once.

## Global Constraints

- No new npm dependencies; no frontend build step (plain `<script defer>` files).
- `.env` variables stay Elia's: `OPENAI_API_KEY`, `OPENAI_REALTIME_MODEL` (default `gpt-realtime-2.1`), `OPENAI_CHAT_MODEL` (default `gpt-4.1-mini`). Key never reaches the browser; live routes stay localhost-only as Elia built them.
- Every Swiss rule, deadline, price or policy term the adviser states must come from a tool result; adviser messages that used tools show their `sources` under the message.
- The adviser is "Mila", StudentCover's adviser in a fictional classroom demo. Copy: information, not advice; the student and the authority decide; not a licensed insurance intermediary.
- No moving face: the portrait is still; only the tile glow reacts to voice.
- Fictional data only (demo student, offers, insurers).
- Existing behaviour must not change: planner, portal, certificate flow, and all existing tests (`npm test` from the repo root) stay green.

## Review Focus

1. The Realtime model calls a tool with invalid arguments (e.g. `update_case {field:"policy", value:"EHIC"}`) → `runTool` returns `{error}` as the function output, the call continues, the case is unchanged (Task 2 test `invalid update is rejected`).
2. The chat model keeps calling tools → server loop stops after 5 rounds and returns the fallback reply (Task 3 test `caps tool rounds`).
3. A case saved by Elia's current version (`{history, work: "free text", trip, priority, draft}`) is in localStorage → page migrates it (keeps history, trip, priority, draft; moves old `work` text into `workNote`) instead of crashing or dropping it (Task 2 test `migrates v1 case`).
4. The remote audio stream is silent in the analyser (Chrome quirk) or the AudioContext is blocked → the call still works and the glow falls back to Realtime speaking events (`output_audio_buffer.started/stopped`) (Task 4 manual check (c)).
5. Function call output too large for the data channel / prompt → `runTool` outputs are compact JSON under 4 000 characters (Task 2 test `outputs stay small`).

---

## File structure

| File | Responsibility |
|---|---|
| `frontend/public/shared/rules.js` (create) | Pure rule functions + constants (UMD: `window.SCRules` / `module.exports`) |
| `frontend/public/shared/adviser-tools.js` (create) | Case schema, migration, tool definitions, `runTool` (UMD: `window.SCTools`) |
| `frontend/public/app/app.js`, `app/index.html` (modify) | Use `SCRules`; load `../shared/rules.js` |
| `backend/src/adviser.js` (modify) | Prompt without fixed facts; tools from `adviser-tools.js`; chat tool loop |
| `frontend/public/app/adviser.html`, `adviser.js`, `adviser.css` (modify) | Call tiles, glow, sources, general case, rule-backed rehearsal |
| `frontend/public/app/mila.svg` (create) | Still adviser portrait |
| `backend/Dockerfile`, `docker-compose.yml`, `.dockerignore` (modify/create) | `shared/` inside the backend image |
| `backend/test/rules.test.js`, `tools.test.js` (create), `adviser.test.js` (modify) | Tests |
| `HANDOFF.md` (create), `README.md` (modify) | Handover, demo script |

---

### Task 1: Shared rules module

**Files:**
- Create: `frontend/public/shared/rules.js`
- Modify: `frontend/public/app/app.js` (constants ~11-36, dates 92-113, plans 165-177, health route 263-275, cover check / life events / simulator 340-389, packDocs 470-475, plan scoring and `stayCost` 575-596), `frontend/public/app/index.html` (add `<script defer src="../shared/rules.js"></script>` before `app.js`)
- Modify: `backend/Dockerfile`, `docker-compose.yml`; create root `.dockerignore`
- Test: `backend/test/rules.test.js`

**Interfaces:**
- Produces (pure; no DOM, no state; texts copied verbatim from app.js):
  - `FIELDS` (today's `fields`), `POLICY = {ehic, priv, none, unsure}`, `ENROL_PROOF`, `CATALOGUE`, `PLANS`, `LIFE_EVENTS` (`{id: {title, html, text}}`, text = html without tags)
  - `SOURCES = {health: "UZH fact sheet, FOPH and SVA Zurich published requirements", costs: "Swiss basic insurance cost sharing (franchise, 10% up to CHF 700, CHF 15 per hospital day)", plans: "Fictional StudentCover demo catalogue", travel: "Fictional sample travel policy (Maria-Rossi-sample-travel-policy.pdf)"}`
  - `addMonths(iso, months) -> iso`; `billingMonths(arrival, departure) -> number`; `exemptionDeadline(arrival) -> iso`
  - `healthRoute({policy, work, level}) -> {id: "swiss"|"ehic"|"private"|"none"|"unsure", title, body, docs: string[], alt?}`
  - `coverCheck(profile, {travelOnly, standard: "unknown"|"ok"|"gaps", docs: {[doc]: bool}, hasCertificate}) -> {level, tag, head, why: string[], docsLeft}`
  - `packDocs(profile) -> string[]`
  - `simulateCosts({cost, days, under25}) -> {hospital, rows: [{franchise, yourCost, worstCase}]}`
  - `comparePlans({needs, priority: "price"|"contact"|"deductible", budget?, arrival, departure, supplement?}) -> {best, ranked: [{route, name, monthly, stay, providers: string[], deductible}], reason}` (stay = monthly × billingMonths + (supplement ? 0 : 5 × ceil(billingMonths / 6)), as `stayCost` today; budget filters on stay)
  - `tripCheck(days) -> {fits: bool, text}` (30-day limit, policy 1 Aug 2028 – 31 Jul 2029, up to CHF 2,000 unused prepaid costs, relocation and routine care excluded; same wording as Elia's `travel()` and his prompt)
- Wrapper: `(function (root, factory) { if (typeof module === "object" && module.exports) module.exports = factory(); else root.SCRules = factory(); })(this, function () { ... })`.
- Docker: backend `build: {context: ., dockerfile: backend/Dockerfile}`; Dockerfile copies `backend/package.json`, `backend/src` → `/app/src`, `frontend/public/shared` → `/app/shared`; backend code loads shared files with `process.env.SHARED_DIR || path.join(__dirname, "../../frontend/public/shared")`, Dockerfile sets `ENV SHARED_DIR=/app/shared`. `.dockerignore`: `.git`, `.env`, `backend/data`, `backend/test`, `node_modules`, `docs`.

- [ ] **Step 1: Failing tests** `backend/test/rules.test.js` (`const R = require("../../frontend/public/shared/rules.js")`):
```js
test("health routes", () => {
  assert.equal(R.healthRoute({policy: R.POLICY.ehic, work: "Working in Switzerland"}).id, "swiss");
  assert.equal(R.healthRoute({policy: R.POLICY.ehic, level: "PhD"}).id, "swiss");
  assert.equal(R.healthRoute({policy: R.POLICY.ehic, work: "No Swiss employment"}).docs.length, 2);
  assert.equal(R.healthRoute({policy: R.POLICY.priv}).docs.length, 3);
  assert.equal(R.healthRoute({policy: R.POLICY.none}).id, "none");
  assert.equal(R.healthRoute({}).id, "unsure");
});
test("dates", () => {
  assert.equal(R.addMonths("2028-01-31", 1), "2028-02-29");
  assert.equal(R.billingMonths("2028-09-01", "2029-02-28"), 6);
  assert.equal(R.exemptionDeadline("2028-09-01"), "2028-12-01");
});
test("cost simulator", () => {
  assert.deepEqual(R.simulateCosts({cost: 6000, days: 3, under25: true}).rows[0], {franchise: 300, yourCost: 870, worstCase: 1000});
  assert.equal(R.simulateCosts({cost: 6000, days: 3, under25: false}).rows[0].yourCost, 915);
});
test("plan comparison matches the adviser's liability example", () => {
  const base = {needs: ["Liability"], arrival: "2028-09-01", departure: "2029-02-28"};
  const p = R.comparePlans({...base, priority: "price"});
  assert.deepEqual(p.ranked.map(r => [r.route, r.stay]), [["Separate", 41], ["Bundle", 53], ["Plus", 71]]);
  assert.equal(R.comparePlans({...base, priority: "deductible"}).best, "Plus");
  const two = R.comparePlans({needs: ["Liability", "Travel"], arrival: base.arrival, departure: base.departure, priority: "contact"});
  assert.equal(two.best, "Bundle");
});
test("cover check and pack", () => {
  const ehic = {policy: R.POLICY.ehic, work: "No Swiss employment"};
  assert.equal(R.coverCheck(ehic, {travelOnly: true, docs: {}}).level, "red");
  assert.equal(R.coverCheck(ehic, {docs: {}, hasCertificate: true}).docsLeft, 1);
  assert.equal(R.packDocs({policy: R.POLICY.none}).length, 2);
});
test("trip check", () => {
  assert.equal(R.tripCheck(30).fits, true);
  assert.equal(R.tripCheck(31).fits, false);
});
```
- [ ] **Step 2:** `npm test` → new tests FAIL (module not found).
- [ ] **Step 3:** Implement `rules.js`; refactor `app.js` to call `SCRules` (map `state.profile` → profile, `state.tools` + `!!state.wallet` → checks), keeping all HTML rendering in app.js; add the script tag; Docker changes.
- [ ] **Step 4:** `npm test` → all PASS (old and new).
- [ ] **Step 5: Manual check:** `npm start`, open the planner, run the README walkthrough with Maria: every screen, recommendation, cover check, simulator table and pack shows the same as on `main`; no console errors. If Docker is available, `docker compose up --build` starts and `/api/health` answers (otherwise note it in HANDOFF).
- [ ] **Step 6:** Commit `refactor: move rule logic into shared/rules.js`.

### Task 2: Case and tools shared by call and chat

**Files:**
- Create: `frontend/public/shared/adviser-tools.js`
- Test: `backend/test/tools.test.js`

**Interfaces:**
- Consumes: `SCRules` / `require(".../rules.js")` (Task 1). In the browser it reads `window.SCRules`; in Node it requires `./rules.js` from the same folder.
- Produces (UMD, global `SCTools`):
  - Case (version 2): `{version: 2, name, policy, work, level, home, arrival, departure, workNote, trip, needs: string[], priority, activities, existing, draft, history: [role, text][]}`. `policy`/`work`/`level`/`home` take `FIELDS` values or `""`; `priority` is `"Lowest price"|"Lower deductible"|"Fewest insurer contacts"|""` (Elia's planner mapping stays valid); `needs` ⊆ `Object.keys(CATALOGUE)`.
  - `blankCase() -> case`; `migrateCase(stored) -> case` (v2 passes through; Elia's v1 `{history, work, trip, priority, draft, activities, existing}` → v2 with `workNote = work`, `work = ""`; anything else → `blankCase()`).
  - `TOOLS`: array of `{name, description, parameters}` (JSON Schema, `additionalProperties: false`). The server maps it to Realtime format (`{type: "function", ...}`) and Responses format (`{type: "function", name, description, parameters, strict: false}`).
  - `runTool(name, args, case) -> {output: object, case, source?: string, update?: {field, value}}`, never throws; unknown tool or invalid args → `{output: {error: "..."}}`, case unchanged.
  - Tools:
    - `update_case({field, value})`: fields `name, policy, work, level, home, arrival, departure, workNote, trip, needs, priority, activities, existing, draft`. Enum fields validated against `FIELDS`; dates `YYYY-MM-DD`, departure after arrival; `trip` integer 1–999; `needs` comma list from `CATALOGUE`; strings ≤ 600 chars. Changing `work` or `policy` clears `draft` (as Elia's `applyUpdate` does for work). Output `{ok: true, case: <the 6 key fields>}`.
    - `health_route()` → `{id, title, body, docs, deadline}` (deadline only with arrival); source `SOURCES.health`.
    - `cover_check({travelOnly?, standard?})` → coverCheck result; source `SOURCES.health`.
    - `life_event({id})` (`id` ∈ `LIFE_EVENTS`) → `{title, text, newRoute}` where `newRoute` is `healthRoute` after the event (`job` → work "Working in Switzerland", `phd` → level "PhD", `canton` → home "Another canton"); does **not** change the case (the model must confirm, then `update_case`); source `SOURCES.health`.
    - `trip_check({days})` → tripCheck; source `SOURCES.travel`.
    - `compare_offers({priority?})` → top 3 of `comparePlans` for the case (needs default `["Liability"]`, as Elia's example); needs arrival/departure else `{error: "arrival and departure needed"}`; source `SOURCES.plans`.
    - `simulate_costs({cost, days, under25})`; source `SOURCES.costs`.
    - `exemption_pack()` → `{docs: packDocs, deadline, where: "SVA Zurich online application (canton of Zurich)"}`; source `SOURCES.health`.
    - `draft_enquiry({question})` → sets `case.draft` to a short enquiry built from the case (name, home insurance, work, dates, question) and returns it.

- [ ] **Step 1: Failing tests** `backend/test/tools.test.js`:
  - `update and route`: `update_case policy=POLICY.ehic`, `work="No Swiss employment"`, `arrival="2028-09-01"` → `health_route` output `id === "ehic"`, `deadline === "2028-12-01"`, `source === SOURCES.health`.
  - `invalid update is rejected`: `update_case {field: "policy", value: "EHIC"}` → `output.error` matches `/one of/`, case deep-equals input.
  - `life event does not change the case`: `life_event {id: "job"}` on the EHIC case → `newRoute.id === "swiss"`, `case.work === "No Swiss employment"`.
  - `migrates v1 case`: `migrateCase({history: [["Adviser","Hi"]], work: "Milan job", trip: 31, priority: "Lowest price", draft: "x"})` → `version 2`, `workNote "Milan job"`, `work ""`, `trip 31`, history kept; `migrateCase("garbage")` → `blankCase()`.
  - `compare needs dates` and `compare matches example` (Liability, 2028-09-01 → 2029-02-28 → stays `[41, 53, 71]`).
  - `outputs stay small`: every tool on a full case → `JSON.stringify(output).length < 4000`.
  - `unknown tool` → `{output: {error}}`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit `feat: shared adviser case and rule tools`.

### Task 3: Server: grounded prompt, tools in the call, tool loop in the chat

**Files:**
- Modify: `backend/src/adviser.js`
- Test: `backend/test/adviser.test.js` (update Elia's tests to the new shapes; keep his SDP/empty-question/quota tests)

**Interfaces:**
- Consumes: `TOOLS`, `runTool`, `migrateCase` (Task 2), loaded with the `SHARED_DIR` rule from Task 1.
- `context` request field becomes the case JSON: `{case: <v2 case without history>, history: last 8 [role, text]}` (≤ 9 000 chars, as now).
- `instructions`: remove Elia's fixed prices and sample-policy sentences. Keep his conversation rules (one question at a time, follow answers, don't re-ask, confirm before recording, untrusted case data, never claim to have sent/bought/processed). Add: you are Mila; first ask the student's name and, step by step, home insurance, any paid work in Switzerland incl. internships and part-time jobs, programme, canton, arrival and departure, then travel and preferences; record confirmed facts with `update_case`; for any rule, deadline, price or policy term call the matching tool and only state what it returned, otherwise say it needs checking; point out gaps and double cover; information not advice, not a licensed intermediary; call replies under 60 words.
- `startCall`: session `tools` = `TOOLS` in Realtime format (replaces the single `update_plan`).
- `followUp(body) -> {reply: string, updates: {field, value}[], sources: string[], case}`: Responses API with `tools`, no `text.format`; loop: run every `function_call` output item with `runTool` on the server-side copy of the case, append the `function_call` items and `{type: "function_call_output", call_id, output: JSON.stringify(output)}` to `input`, call again; stop when the response has no function calls (reply = output_text) or after 5 rounds (reply = `"Sorry, I lost track. Could you ask that again?"`). `updates` = the applied `update_case` args; `sources` = unique sources.

- [ ] **Step 1: Failing tests** (mock `fetch` with queued responses, like Elia's tests):
  - `call session gets the rule tools`: `startCall` → session `tools.map(t => t.name)` includes `"health_route"` and `"update_case"`, every tool has `type: "function"`, `instructions` does not match `/CHF 41/`.
  - `chat runs tools and returns sources`: queue `[function_call update_case {field:"work", value:"Working in Switzerland"}, function_call health_route]`, then output_text `"You will probably need Swiss health insurance."` → `updates` deep-equals `[{field:"work", value:"Working in Switzerland"}]`, `sources` includes the health source, second request `input` contains a `function_call_output` whose output includes `"swiss"`.
  - `caps tool rounds`: always a `health_route` call → fallback reply, fetch called 5 times.
  - Elia's three existing tests adapted to the new context shape and still passing.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** `npm test` PASS. **Step 5:** Commit `feat: ground adviser call and chat in rule tools`.

### Task 4: Call view: portrait tiles, speaking glow, sources

**Files:**
- Create: `frontend/public/app/mila.svg`
- Modify: `frontend/public/app/adviser.html`, `adviser.css`, `adviser.js`

**Interfaces:**
- Consumes: `SCTools` (Task 2; add `<script defer src="../shared/rules.js">` and `../shared/adviser-tools.js` before `adviser.js`), `/api/adviser` and `/api/adviser/chat` shapes (Task 3).
- `adviser.js` state becomes the v2 case via `SCTools.migrateCase(JSON.parse(localStorage...))`; history items may carry sources: `[role, text, sources?]`.
- Realtime data channel: replace the `update_plan` branch with: on `response.function_call_arguments.done` run `SCTools.runTool(m.name, JSON.parse(m.arguments), state)`, send `function_call_output` with `JSON.stringify(output)`, remember `source` and attach collected sources to the next adviser transcript; keep Elia's `awaitingToolResponse` → `response.create` logic. Chat: apply `result.case` fields from `result.updates` via `runTool("update_case", ...)` locally and show `result.sources`.
- Planner bridge stays: "Return to planner" posts `priority` as today.

- [ ] **Step 1: Portrait.** `mila.svg`: original illustrated head-and-shoulders portrait, flat style, calm friendly expression, colours from the app palette (`#164d40`, `#cdf293`, `#f4f6f1`). Still image, no separate mouth parts. Not a photo, not a real person. Check at 96 px and 320 px.
- [ ] **Step 2: Layout** in `adviser.html` above the log:
  ```
  ┌ tile ───────────────┐ ┌ tile ───────────────┐
  │  (Mila portrait)    │ │  (initial of name)  │
  │  Mila · Adviser     │ │  <name> · You       │
  └─────────────────────┘ └─────────────────────┘
  caption: last adviser line (live)      sources: "UZH fact sheet, FOPH and SVA Zurich…"
  ```
  Shared screen (`aside`) shows: Name, Home insurance, Work in Switzerland, Programme, Canton, Arrival–departure, Health route (title from `health_route` when known), Travel, Preference, offers from `compare_offers` (replacing the hard-coded `offers` array), draft.
- [ ] **Step 3: Glow.** `speakingGlow(stream, tile)`: `AudioContext` created in the "Start AI call" click handler; `createMediaStreamSource(stream)` → `AnalyserNode` (`fftSize 512`), **not** connected to `destination` (Elia's `<audio>` element keeps playing the sound); every animation frame compute RMS of `getByteTimeDomainData`; `tile.classList.toggle("speaking", rms > 6)` and `tile.style.setProperty("--level", Math.min(rms / 30, 1))`. CSS: `.tile.speaking { box-shadow: 0 0 0 3px #cdf293, 0 0 calc(8px + 24px * var(--level)) #cdf293; transition: box-shadow 120ms }`. Hook adviser tile on `pc.ontrack` (keep setting `audio.srcObject`), student tile on the mic stream. Fallback: on data-channel `output_audio_buffer.started` / `.stopped` toggle the adviser tile class if the analyser stays at 0 for the first 2 s of a response. Guided rehearsal: toggle adviser tile on `SpeechSynthesisUtterance` `onstart` / `onend`. Stop and close the context in `stopCall`. Query parameter `glow=events` skips the analyser (for checking the fallback).
- [ ] **Step 4: Sources.** Adviser messages with sources render a small muted line "Source: …" under the text.
- [ ] **Step 5: Manual checks (Chrome, `npm start`, key in `.env`):** (a) call connects, Mila greets and asks the name; the adviser tile glows while she speaks and the student tile while you speak; nothing else moves. (b) Say "I have an EHIC from Italy and I work Saturdays in Milan": the shared screen fills, she asks whether any paid work happens in Switzerland, the health route answer shows its source. (c) Open `adviser.html?glow=events` (forces the fallback by skipping the analyser): the adviser tile still glows while she speaks. (d) End call → follow-up chat "I've just started an internship in Zurich" → work updates to "Working in Switzerland", route changes to Swiss health insurance with source. (e) Reload: case and history are kept; an old saved case from Elia's version loads. (f) Planner, portal and certificate flow unchanged.
- [ ] **Step 6:** Commit `feat: video-call tiles with speaking glow and visible sources`.

### Task 5: Guided rehearsal follows the health-insurance story

**Files:**
- Modify: `frontend/public/app/adviser.js` (`rehearsal()` and the suggested-reply buttons in `render()`)

**Interfaces:**
- Consumes: `SCTools.runTool` (Task 2). Every rehearsal reply that states a rule is built from a `runTool` output and carries its source, so the scripted replies say the same as the live AI.
- Story for a fictional student ("Luca", Italian, EHIC, UZH exchange, arrives 2028-09-01, leaves 2029-02-28). Suggested replies, in order: name → "I have an Italian EHIC" → "I work Saturdays in Milan" → "Only in Milan" (records `work: "No Swiss employment"`, `workNote`) → "Exchange at UZH, living in Zurich" → dates → `health_route` (EHIC exemption, docs, deadline) → "My longest trip is 31 days" (`trip_check`) → "Lowest price" (`compare_offers`) → "Draft my enquiry" (`draft_enquiry`). After the end: "I've just started an internship in Zurich" → `life_event job`, then `update_case work "Working in Switzerland"` and the new `health_route`. Free text still uses Elia's regex matching, extended for these lines.

- [ ] **Step 1:** Add a test-free self-check: with the server stopped (static mode, `python3 -m http.server` in `frontend/public`), click through every suggested reply; each rule reply shows a source; the final internship step changes the route to Swiss insurance.
- [ ] **Step 2:** Commit `feat: rule-backed guided rehearsal`.

### Task 6: Handover

**Files:**
- Create: `HANDOFF.md`; Modify: `README.md` ("Run the live AI adviser" section, settings, production notes: case data and audio go to OpenAI, insurance-intermediary rules, data protection)

- [ ] **Step 1:** `HANDOFF.md`: what changed on the branch and why (grounding, tools in both transports, tiles + glow), how to run, `.env` keys, what was tested and what was not (Docker, Safari/Firefox), open items in priority order (prompt tuning with Nicolas/Alexandra as a fictional case, presentation demo script, merge to `main`), the 2-minute demo script (call → EHIC + Milan job → route with source → 31-day trip → lowest price → draft → end call → internship in chat → new route), venue fallback (guided rehearsal), Chrome required for the call.
- [ ] **Step 2:** Follow `HANDOFF.md` from a fresh terminal exactly as written; fix anything that fails. `npm test` green. Commit `docs: adviser handover`. Push the branch and tell Elia.
