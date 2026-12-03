# StudentCover AI Adviser: cards, planner hand-off, memory — design

Date: 3 Dec 2026 · Owner: Mike · Deadline: 9 Dec presentation · Builds on: `feature/live-ai-adviser` (adviser grounded in
`shared/rules.js` and `shared/adviser-tools.js`, see `2026-12-03-ai-adviser-design.md` and `HANDOFF.md`)

## Why
The adviser now answers from StudentCover's rules, but on stage it still looks like a chat log. For the 9 Dec demo the
group wants the full journey to be visible in two minutes: talk to Mila → see what she checked → land in a planner that
is already filled in → come back later and Mila knows what is still open. "Remembers you and prepares the paperwork" is
the USP over comparison sites; these three features make it visible.

Out of the six ideas discussed, only these three are needed for 9 Dec. Letter explaining, language switching and the
grounding check come later or not at all. Usage limits are not needed (only the group uses the live AI, on a presenter
laptop; the live routes stay localhost-only). Recommended outside the code: a monthly budget limit on the OpenAI project.

## Goals
1. **Cards in the conversation.** When Mila uses a rule tool, a card appears directly under that message showing the
   tool's result (route with a coloured status label, documents, deadline countdown, offers table, trip check, cost
   table, to-do list). The card carries the source line. Same in the live call, the follow-up chat and the guided
   rehearsal. Cards are saved with the conversation.
2. **Short shared screen.** The right panel becomes a short summary (name, health route, deadline with days left,
   documents ready x of y, best offer, trip, preference) plus the editable draft.
3. **Tick it off.** The student ticks items off (documents ready, applied to SVA, enquiry sent) on the cards. Ticks are
   stored in the case and every card, the summary, the welcome-back and the planner see them. Mila can also record a
   tick when the student tells her ("I applied yesterday"), after confirming.
4. **Welcome back.** When the student opens the adviser room again with an existing conversation, Mila opens with what
   is still open, most urgent first, as a message with a to-do card. Countdowns use the real current date. In a live
   call, Mila starts by checking open items and mentions the most urgent one.
5. **Take it to the planner.** One button in the adviser room hands the whole case to the planner, which opens on the
   profile step already filled in (and with ticked documents and "applied" carried over to its checklist).
6. **Demo story on real dates.** Luca arrives 15 Sep 2026 and leaves 28 Feb 2027 (still six billing months, so offers stay
   CHF 41 / 53 / 71). On 9 Dec 2026 his deadline (15 Dec 2026) is 6 days away.

## Non-goals
- Letter explaining, language switching, grounding-check evaluation, usage limits (later or never).
- A simulated "demo today" clock. Dates are real.
- Server-side storage, accounts, sending anything to an authority or insurer.
- Rebuilding how the planner stores its data (one shared store) — too risky before 9 Dec.
- Changing the sample travel policy PDF.

## Anti-goals
- A card, label, countdown or to-do item that states a rule, deadline, price or policy term not produced by a tool.
- Mila nagging: the same welcome-back added again and again on reloads.
- Losing ticks or cards when the saved case is migrated or the page reloads.
- The planner overwriting what the student typed without them asking for it.
- Mila ticking something off without the student confirming it.

## Constraints
- Same as the first design: no new dependencies, no build step, key stays on the server, live AI localhost-only,
  fictional data, information not advice, still portrait.
- Browser storage per origin: adviser and planner are on the same origin (both `npm start` and Docker), so the planner
  can read the adviser's saved case.
- All existing tests stay green; planner behaviour unchanged unless the student uses the hand-off button.

## Approaches considered
1. **Cards and to-do list built in the browser from tool results (chosen).** Tool outputs are already structured and
   sourced; save them with the message and draw them. A new shared tool computes open items from the case and ticks.
   Hand-off through the browser's saved case. No extra AI calls, grounded by construction, rehearsal gets the same cards.
2. **The AI writes the cards** in its reply. Rejected: breaks the "nothing on screen is made up" rule, costs more, the
   rehearsal could not do it.
3. **One shared data store for planner and adviser.** Cleanest long term, about two days of rework of the planner.
   Rejected for the 9 Dec deadline.

Card placement (decided with mockups): **in the conversation**, under the message that used the tool (option B), with the
shared screen reduced to a summary. Rejected: shared screen as a stack of cards (A), large "screen share" card under the
call tiles (C).

Demo dates (decided): real dates, story moved to 15 Sep 2026 → 28 Feb 2027 for urgency on presentation day. Rejected:
keeping 2028 (no countdown), 1 Feb 2027 (countdown of ~140 days, no urgency).

How the student marks progress (decided): **ticking items off** on the cards.

## Design

### Case (shared/adviser-tools.js)
- New case field `done`: object of item id → `true` (absent = not done). Item ids: each document name from
  `packDocs`, `"applied"` (exemption application submitted), `"insured"` (Swiss insurance taken out, for the Swiss route),
  `"enquiry"` (enquiry sent). `migrateCase` keeps valid `done` entries and drops unknown ones; v2 cases without `done`
  get `{}`.
- History entries become `[role, text, sources?, cards?]`; `cards` is a list of `{tool, output, source}` snapshots.
  `migrateCase` keeps valid cards (tool name in the card list, output an object, total size bounded) and drops the rest.
  Older entries without cards stay valid.
- `runTool(name, args, case, env?)` gets an optional `env = {today: "YYYY-MM-DD"}`; default is the real local date. Only
  date-dependent tools read it. Tests pass a fixed date.

### New tools
- `open_items()` → `{today, deadline, daysLeft, route, items: [{id, label, kind: "doc"|"action"|"fact"|"gap", done?, tickable}]}`.
  Items, most urgent first: missing facts (name, insurance, work, programme, canton, dates); for the exemption routes
  (ehic, private) each document and "Apply to SVA Zurich"; for the Swiss and no-cover routes "Take out Swiss health
  insurance"; "Send your enquiry" when a draft exists; gaps from the trip check (over the limit, or stay outside the
  sample policy's period). Deadline: three months after arrival to prove cover (the planner's existing reminder rule),
  for every route except "unsure"; `daysLeft` negative when passed. Source: health.
- `mark_done({item, done})` → records or clears a tick; `item` must be one of the tickable open item ids. Mila only calls
  it after the student confirmed. Returns an `update` like `update_case` so the chat can carry it to the browser.
- `exemption_pack` output gains `daysLeft` (from `env.today`). `trip_check` keeps its current output, which already
  reports a stay outside the policy period.

### Cards (browser, frontend/public/app/adviser.js + adviser.css)
- Live call: function-call results collected during a response are attached to the next adviser transcript as cards
  (next to the sources collected today). Chat: the server returns `cards` alongside `reply, updates, sources, case`.
  Rehearsal: its tool calls attach cards the same way.
- One card per tool result, except `update_case`, `mark_done` and `draft_enquiry` (the draft shows in the panel).
  Card kinds: health route (status label from the route: exemption possible = "Check" until all documents and
  "applied" are ticked, then "Ready"; Swiss insurance needed = "Stop"; private policy = "Check"; no cover = "Stop";
  unsure = "Info"), cover check, life event (route before → after), trip check ("Fits" or "Gap"), offers table, cost
  table, exemption checklist with tick boxes and countdown, open items with tick boxes.
- Card content is the saved snapshot; tick boxes and countdowns are live (current case and today's date), so ticking on
  any card updates every card, the summary and the case.
- Countdown text: "Apply by 15 Dec 2026 · 6 days left", "· today", "· 3 days ago — act now".
- Sources move from the plain "Source:" line under the message into each card; messages with sources but no card keep
  the line.

### Shared screen
Short summary list: name, health route (title), deadline with days left, documents ready x of y, best offer (name and
stay total), trip (fits / gap), preference; then the draft editor and the hand-off button. Values come from the same
tools as today (computed at render, not stored).

### Welcome back
- Trigger: the adviser room loads with a conversation that already has student messages, and the last history entry is
  not already a welcome-back. Not added during a running call or when the conversation is only the greeting.
- Content (local, no AI call): "Welcome back, Luca." + the most urgent open item in one sentence + an `open_items` card.
  If nothing is open: a short "Everything on your list is done" message with the card.
- Live call: the prompt tells Mila to call `open_items` at the start when the case has a conversation and to mention the
  most urgent item before asking anything new.

### Hand-off to the planner
- Button "Take this to my planner" in the shared screen (and the existing "Return to planner" keeps only returning).
  Inside the dialog it posts a message to the planner; standalone it navigates to the planner with a flag.
- The planner reads the adviser's saved case and fills: first name from `name`, insurance, work, programme, canton,
  arrival, departure (fixed, not recomputed), needs (if any), priority, longest trip, ticked documents into its cover
  check, "applied" → exemption checklist "waiting for a decision". It leaves the Maria example mode, opens the profile
  step and shows a note: "Filled in from your conversation with Mila. Check the details and add the missing ones."
  Fields the student already typed in the planner are overwritten only by this explicit button.

### Demo story
Rehearsal suggestions and the HANDOFF/README demo script use 15 Sep 2026 → 28 Feb 2027. The trip-check card will also
report that the stay is outside the fictional sample policy's period (Aug 2028 – Jul 2029); Mila presents it as a gap
to check. Story order stays: name → EHIC → Saturdays in Milan → only in Milan → exchange at UZH, Zurich → dates → route
card with countdown → 31-day trip → lowest price → draft → end call → internship in chat → route changes → close and
reopen the room → welcome back with open items → tick documents → take it to the planner.

## Calls made while writing this (check these)
- Cards are not sent to the AI: the call and chat context keep sending only `[role, text]` of recent messages plus the
  case; the model can re-run a tool when it needs a result again.
- Storage: cards are kept on the last 40 history entries only (older entries keep their text), so the saved case stays
  small.
- The hand-off is one way (adviser → planner). Ticks made later in the planner's own checklist do not flow back,
  because the planner does not keep its data across reloads.
- The "prove your cover within three months" deadline is shown for the Swiss and no-cover routes too, using the
  planner's existing reminder rule; before this, the adviser only showed it for exemption routes.

## Left to the builder
Card visual details within the existing UZH theme, exact wording of welcome-back and to-do labels (facts and dates
only from tool outputs), how the planner note looks, test names, keeping old `2028` rule tests or moving them.
