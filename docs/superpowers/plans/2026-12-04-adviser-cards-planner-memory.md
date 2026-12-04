# Adviser cards, planner hand-off and memory — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show Mila's tool results as cards in the conversation, let the student tick items off, have Mila welcome the student back with what is still open, and hand the whole case to the planner.

**Architecture:** All new logic that decides something (open items, status labels, welcome-back, planner mapping) is pure and lives in `shared/adviser-tools.js`, tested in Node. The browser (`app/adviser.js`) only draws what those functions return; the server chat loop only forwards card snapshots. The planner reads the adviser's saved case through a pure mapping.

**Tech Stack:** Node ≥ 22.9 (`node:test`), plain browser JS/CSS, no dependencies, no build step.

**Spec:** `docs/superpowers/specs/2026-12-03-adviser-cards-planner-memory-design.md` (builds on `docs/superpowers/specs/2026-12-03-ai-adviser-design.md`)

## Global Constraints

- No new npm dependencies; no frontend build step; key stays on the server; live AI localhost-only.
- Every rule, deadline, price or policy term on a card, label, countdown or to-do item comes from a tool output.
- Dates are real: `today` is the local date (`YYYY-MM-DD`); no simulated clock.
- Demo story: Luca, Italian EHIC, Saturdays in Milan, exchange at UZH, living in Zurich, arrives `2026-09-15`, leaves `2027-02-28` (six billing months: offers CHF 41 / 53 / 71).
- Cards are kept on the last 40 history entries only; cards are never sent to the AI (context stays `[role, text]` + case).
- Hand-off is one way (adviser → planner) and only on the explicit button.
- `npm test` stays green; planner behaviour unchanged unless the hand-off button is used.

## Review Focus

1. Deadline already passed (today after arrival + 3 months) → `daysLeft` negative, countdown reads "N days ago — act now", item still listed first (Task 1 test `passed deadline`).
2. Case without arrival or without insurance → `open_items` lists the missing facts, no deadline, no crash; `exemption_pack` has no `daysLeft` (Task 1 test `open items without dates`).
3. `mark_done` for an item that is not tickable on the current route (e.g. `applied` on the Swiss route) → `{error}`, case unchanged (Task 1 test `mark_done validates`).
4. Stored history with broken or oversized cards (from a crash, a manual edit, an old build) → `migrateCase` drops invalid cards, keeps text, keeps cards only on the last 40 entries (Task 1 test `migrates cards and done`).
5. Hand-off with an empty case (student never talked to Mila) → `toPlannerState` returns `null`, planner untouched, button disabled (Task 4 test `empty case does not hand off`).

---

## File structure

| File | Change |
|---|---|
| `frontend/public/shared/adviser-tools.js` | `done`, cards in history, `env.today`, tools `open_items` and `mark_done`, helpers `today`, `openItems`, `routeStatus`, `welcomeBack`, `needsWelcomeBack`, `toPlannerState` |
| `backend/src/adviser.js` | chat returns `cards`; prompt lines for `open_items` / `mark_done` |
| `frontend/public/app/adviser.js`, `adviser.css`, `adviser.html` | cards, ticks, summary panel, welcome-back, hand-off button, rehearsal dates |
| `frontend/public/app/app.js`, `app/index.html` | apply the hand-off |
| `backend/test/tools.test.js`, `backend/test/adviser.test.js` | tests |
| `HANDOFF.md`, `README.md` | new dates and demo script |

---

### Task 1: Case, open items and ticks (shared)

**Files:**
- Modify: `frontend/public/shared/adviser-tools.js`
- Test: `backend/test/tools.test.js`

**Interfaces:**
- Consumes: `SCRules` (`healthRoute`, `packDocs`, `exemptionDeadline`, `tripCheck`, `SOURCES`).
- Produces:
  - Case field `done: {[itemId]: true}`; `blankCase().done` is `{}`. Item ids: document names from `packDocs`, `"applied"`, `"insured"`, `"enquiry"`.
  - History entry `[role, text, sources?, cards?]`; card `{tool: string, output: object, source?: string, welcome?: true}`.
  - `CARD_TOOLS = ["health_route","cover_check","life_event","trip_check","compare_offers","simulate_costs","exemption_pack","open_items"]`.
  - `today() -> "YYYY-MM-DD"` (local date).
  - `runTool(name, args, case, env = {today: today()})`.
  - `openItems(case, today) -> {today, deadline?, daysLeft?, route, items: [{id, label, kind: "fact"|"doc"|"action"|"gap", tickable: boolean, done: boolean}]}` — order: facts, then not-done tickables (docs, then actions), then gaps, then done items.
  - `routeStatus(case) -> {label: "Ready"|"Check"|"Stop"|"Info", level: "green"|"amber"|"red"|"grey"}` — ehic: Ready only when every pack doc and `applied` are done, else Check; private: Check; swiss and none: Stop; unsure: Info.
  - Tool `open_items()` → `openItems(case, env.today)`, source `SOURCES.health`.
  - Tool `mark_done({item, done})` → `{ok: true, item, done}`, `update: {field: "done", value: {item, done}}`; error when `item` is not a tickable id of `openItems` for the current case.
  - Tool `exemption_pack` output gains `daysLeft` when the case has an arrival.
  - Deadline rule: `exemptionDeadline(arrival)` for every route except `unsure`.
  - Tickable actions: `applied` (routes ehic, private), `insured` (routes swiss, none), `enquiry` (when `draft` is not empty).
  - Gaps: `gap:trip-limit` when `trip > 30`; `gap:policy-period` when `tripCheck(trip, arrival, departure)` reports the stay outside the policy period (only when `trip` and both dates are set). Labels from the `tripCheck` text.

- [ ] **Step 1: Failing tests** in `backend/test/tools.test.js` (Luca = EHIC, "No Swiss employment", Exchange, Zurich, `2026-09-15` → `2027-02-28`, name "Luca"):
```js
test("open items count down from today", () => {
  const o = T.runTool("open_items", {}, luca(), {today: "2026-12-09"}).output;
  assert.equal(o.deadline, "2026-12-15");
  assert.equal(o.daysLeft, 6);
  assert.deepEqual(o.items.filter(i => i.tickable).map(i => i.id), [R.ENROL_PROOF, "Copy of your EHIC or GHIC", "applied"]);
});
test("passed deadline", () => {
  const o = T.openItems(luca(), "2026-12-18");
  assert.equal(o.daysLeft, -3);
  assert.equal(o.items[0].tickable, true);
});
test("open items without dates", () => {
  const o = T.openItems(T.blankCase(), "2026-12-09");
  assert.equal(o.deadline, undefined);
  assert.ok(o.items.some(i => i.id === "fact:policy" && i.kind === "fact"));
  assert.equal(T.runTool("exemption_pack", {}, T.blankCase()).output.daysLeft, undefined);
});
test("ticks change status and are validated", () => {
  let c = luca();
  assert.equal(T.routeStatus(c).label, "Check");
  for (const item of [R.ENROL_PROOF, "Copy of your EHIC or GHIC", "applied"]) c = T.runTool("mark_done", {item, done: true}, c).case;
  assert.equal(T.routeStatus(c).label, "Ready");
  assert.equal(T.openItems(c, "2026-12-09").items.at(-1).done, true);
  const r = T.runTool("mark_done", {item: R.ENROL_PROOF, done: true}, c);
  assert.deepEqual(r.update, {field: "done", value: {item: R.ENROL_PROOF, done: true}});
});
test("mark_done validates", () => {
  const swiss = {...luca(), work: "Working in Switzerland"};
  const r = T.runTool("mark_done", {item: "applied", done: true}, swiss);
  assert.ok(r.output.error);
  assert.deepEqual(r.case, swiss);
  assert.equal(T.routeStatus(swiss).label, "Stop");
  assert.ok(T.runTool("mark_done", {item: "insured", done: true}, swiss).case.done.insured);
});
test("gaps from the trip", () => {
  const ids = T.openItems({...luca(), trip: 31}, "2026-12-09").items.filter(i => i.kind === "gap").map(i => i.id);
  assert.deepEqual(ids, ["gap:trip-limit", "gap:policy-period"]);
});
test("migrates cards and done", () => {
  const good = {tool: "health_route", output: {id: "ehic"}, source: R.SOURCES.health};
  const history = Array.from({length: 45}, (_, i) => ["Adviser", "m" + i, [], [good, {tool: "evil", output: 1}]]);
  const m = T.migrateCase({...T.blankCase(), history, done: {applied: true, hacked: "yes"}});
  assert.deepEqual(m.done, {applied: true});
  assert.equal(m.history[0].length <= 3, true);            // older than the last 40: text only
  assert.deepEqual(m.history.at(-1)[3], [good]);          // invalid card dropped
  assert.deepEqual(T.migrateCase({...T.blankCase()}).done, {});
});
```
Also extend the existing `outputs stay small` loop with `open_items` and `mark_done` (`{item: "applied", done: true}`).
- [ ] **Step 2:** `npm test` → the new tests FAIL (`openItems` / `mark_done` missing).
- [ ] **Step 3:** Implement the interfaces above. `done` keys are validated against all possible ids (document names of every route, `applied`, `insured`, `enquiry`); card validation: tool in `CARD_TOOLS`, `output` a plain object, `JSON.stringify(card).length < 4000`, at most 6 cards per entry. Add `open_items` and `mark_done` to `TOOLS` with `additionalProperties: false` (`mark_done.item` is a string, `done` a boolean, both required).
- [ ] **Step 4:** `npm test` → all PASS.
- [ ] **Step 5:** Commit `feat: open items, ticks and card snapshots in the adviser case`.

### Task 2: Server: cards in chat replies, prompt for memory

**Files:**
- Modify: `backend/src/adviser.js`
- Test: `backend/test/adviser.test.js`

**Interfaces:**
- Consumes: `runTool`, `CARD_TOOLS` (Task 1).
- Produces: `followUp(body) -> {reply, updates, sources, cards: [{tool, output, source}], case}`; `updates` includes `{field: "done", value: {item, done}}` from `mark_done`.

- [ ] **Step 1: Failing tests:**
  - `chat returns cards`: queue `health_route` + `update_case` calls, then text → `cards.map(c => c.tool)` equals `["health_route"]`, `cards[0].source === R.SOURCES.health`, `cards[0].output.id` present.
  - `chat carries ticks`: queue `mark_done {item: "applied", done: true}` on the EHIC context, then text → `updates` deep-equals `[{field: "done", value: {item: "applied", done: true}}]`, `case.done.applied === true`.
  - `prompt covers memory`: `startCall` instructions match `/open_items/` and `/mark_done/`.
- [ ] **Step 2:** FAIL. **Step 3:** Push `{tool, output, source}` for every successful tool result whose name is in `CARD_TOOLS`. Add to `instructions`: "When the case already has a conversation, start by calling open_items and mention the most urgent open item before asking anything new." and "When the student says something on their list is done, confirm it, then record it with mark_done." **Step 4:** `npm test` PASS. **Step 5:** Commit `feat: chat returns cards and records ticks`.

### Task 3: Cards, ticks and summary in the adviser room

**Files:**
- Modify: `frontend/public/app/adviser.js`, `adviser.css`, `adviser.html`

**Interfaces:**
- Consumes: Task 1 helpers and tools; Task 2 response shape.
- Produces (in `adviser.js`): `say(role, text, sources?, cards?)`; `renderCard(card) -> HTMLElement`; ticking a box calls `tool("mark_done", {item, done})` then `render()`. Chat applies updates with `u.field === "done" ? tool("mark_done", u.value) : tool("update_case", u)`.

- [ ] **Step 1:** Live call: collect `{tool, output, source}` for `CARD_TOOLS` results alongside `callSources`; attach both on `response.output_audio_transcript.done`. Chat: pass `result.cards`. Rehearsal: `tool()` collects cards like sources; `rehearsal()` returns `{text, sources, cards}`.
- [ ] **Step 2:** `renderCard`: one element per card kind (see spec "Cards"): health route with `routeStatus` label (`.tag.green|amber|red|grey`), documents, countdown; cover check; life event (before → after title); trip check ("Fits" / "Gap"); offers table; cost table (franchise, your cost, worst case); exemption pack and open items with tick boxes (`input[type=checkbox][data-item]`, checked from the current `state.done`). Countdown copy from the spec: "Apply by 15 Dec 2026 · 6 days left" / "· today" / "· 3 days ago — act now", computed from `T.today()` at render. Source line inside the card; messages with sources but no cards keep the old source line. Card styles in `adviser.css` follow the UZH theme (white card, left colour bar, 4 px radius).
- [ ] **Step 3:** Shared screen: replace the long field list with the summary (name, health route, deadline with days left, documents ready x of y, best offer name + stay total, trip fits/gap, preference), then draft, then the "Take this to my planner" button (`#handoff`, wired in Task 4).
- [ ] **Step 4: Manual checks** (static server, guided rehearsal): every rule reply shows its card with source; ticking a document on one card ticks it on every card and updates "documents ready"; the label turns Ready after both documents and "applied"; reload keeps cards and ticks; phone width (375 px) has no horizontal scroll; `npm test` green.
- [ ] **Step 5:** Commit `feat: tool result cards and ticks in the adviser room`.

### Task 4: Welcome back, planner hand-off, demo dates

**Files:**
- Modify: `frontend/public/shared/adviser-tools.js`, `frontend/public/app/adviser.js`, `frontend/public/app/app.js`, `frontend/public/app/index.html`, `HANDOFF.md`, `README.md`
- Test: `backend/test/tools.test.js`

**Interfaces:**
- Consumes: `openItems` (Task 1), cards (Task 3).
- Produces:
  - `needsWelcomeBack(case) -> boolean`: true when history has at least one non-"Adviser" entry and the last entry has no card with `welcome: true`.
  - `welcomeBack(case, today) -> {text, card: {tool: "open_items", output, source, welcome: true}}`; text starts "Welcome back, <name>." (or "Welcome back." without a name), then the most urgent open item in one sentence; with nothing open: "Everything on your list is done."
  - `toPlannerState(case) -> null | {profile: {first, policy, work, level, home}, arrival, departure, needs, priority: "price"|"deductible"|"contact"|"", tripDays, docs: {[doc]: true}, exemption: "pending"|"prepare"}`; `null` when the case has none of name, policy, work, arrival.
  - Planner global handler: on `adviser-handoff` (dialog message `{type: "adviser-handoff"}` or page load with `?handoff=1`), read `studentcover.adviser.v2`, apply `toPlannerState`, set `example: false`, `customDeparture: true`, `tools.docs`, `exemption`, go to step 0 and show the note "Filled in from your conversation with Mila. Check the details and add the missing ones."

- [ ] **Step 1: Failing tests:**
  - `welcome back once`: Luca case with history `[["Adviser","Hi"],["Student","I'm Luca"]]` → `needsWelcomeBack` true; after pushing `["Adviser", w.text, [], [w.card]]` → false; `w.text` starts with "Welcome back, Luca." and contains "15 Dec 2026"; greeting-only history → false.
  - `welcome back when all done`: all tickables done, all facts set, no trip → text contains "Everything on your list is done".
  - `planner mapping`: Luca with `priority: "Lowest price"`, `trip: 31`, `done: {applied: true, [R.ENROL_PROOF]: true}` → `{profile: {first: "Luca", policy: R.POLICY.ehic, work: "No Swiss employment", level: "Exchange", home: "Zurich"}, arrival: "2026-09-15", departure: "2027-02-28", priority: "price", tripDays: 31, exemption: "pending"}` and `docs` deep-equals `{[R.ENROL_PROOF]: true}`.
  - `empty case does not hand off`: `toPlannerState(T.blankCase())` is `null`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement the helpers. In `adviser.js`: on load (not during a call) `if (T.needsWelcomeBack(state)) { const w = T.welcomeBack(state, T.today()); say("Adviser", w.text, [w.card.source], [w.card]); }`; `#handoff` disabled when `toPlannerState(state)` is `null`, posts `{type: "adviser-handoff"}` inside the dialog, else navigates to `index.html?handoff=1` (keep other query params). In `index.html` load `../shared/adviser-tools.js` after `rules.js` and forward the message as a window event; in `app.js` apply as above. Rehearsal suggestion dates → `"2026-09-15 to 2027-02-28"`; free-text date fallback for "15 sep 2026 … 28 feb 2027". HANDOFF.md and README demo script: new dates, cards, ticks, reopen → welcome back, hand-off.
- [ ] **Step 4:** `npm test` PASS. **Manual checks:** full rehearsal → close and reopen the room → one welcome-back with the to-do card (reload again: no second one); tick both documents and "applied" on the card → route card label Ready; "Take this to my planner" from the dialog and from the standalone page → planner profile step filled (name, insurance, work, programme, canton, dates), trip 31, priority lowest price, cover-check documents ticked, exemption checklist "Waiting for a decision"; Maria example and own-details flows unchanged without the button.
- [ ] **Step 5:** Commit `feat: welcome back with open items and hand-off to the planner`.
