# Handover: AI adviser (branch `feature/live-ai-adviser`)

Date: 3 Dec 2026 · Presentation: 9 Dec · Spec: `docs/superpowers/specs/2026-12-03-ai-adviser-design.md` · Plan: `docs/superpowers/plans/2026-12-03-ai-adviser.md`

## What changed and why

Elia's branch already had the live voice call (OpenAI Realtime over WebRTC), the follow-up chat and the shared screen.
On top of that:

1. **Grounding.** The rules moved out of `app/app.js` into `frontend/public/shared/rules.js` (health-insurance route,
   cover check, life events, cost simulator, plan comparison, dates, sample travel policy). The planner uses the same
   file, so its screens are unchanged (checked screen by screen against the previous version).
2. **Same tools for call and chat.** `frontend/public/shared/adviser-tools.js` defines the case, the tools and `runTool`:
   `update_case`, `health_route`, `cover_check`, `life_event`, `trip_check`, `compare_offers`, `simulate_costs`,
   `exemption_pack`, `draft_enquiry`. The call runs them in the browser (function calls over the WebRTC data channel);
   the chat runs them on the server (`backend/src/adviser.js`, at most 5 tool rounds). The prompt no longer contains
   prices or policy facts: Mila may only state rules, deadlines and prices that a tool returned. Messages that used a
   tool show its source under the text.
3. **Any student, health-insurance questions.** Mila asks the name, home insurance, paid work in Switzerland
   (incl. internships and part-time jobs), programme, canton, dates, then travel and preferences. Cases saved by the
   previous version are migrated (old work text moves to the work note).
4. **Video-call look.** Mila's tile (still illustrated portrait, `app/mila.svg`) and the student's tile. The tile of
   whoever speaks glows with their voice level (Web Audio `AnalyserNode`). If the adviser's audio reads as silent
   (a known Chrome quirk with remote WebRTC audio), the glow falls back to Realtime speaking events. Live captions
   under the tiles. Nothing in the face moves.
5. **Guided rehearsal** (no key, no network) follows the same story with the same tools, so its answers match the live AI.
6. Docker: the backend image is built from the repository root and includes `shared/`.

## Run it

Node 22.9 or later, Chrome for the call.

```bash
cp .env.example .env      # then set OPENAI_API_KEY in .env
npm test
npm start
```

Open http://127.0.0.1:8088/app/adviser.html (or the planner at http://127.0.0.1:8088/app/ → **Talk to your adviser**).
`.env` keys: `OPENAI_API_KEY` (required for live AI), `OPENAI_REALTIME_MODEL` (default `gpt-realtime-2.1`),
`OPENAI_CHAT_MODEL` (default `gpt-4.1-mini`), `PORT` (default 8088 in `.env.example`). The key stays on the server;
the live routes only answer on localhost.

Without a key, or without network: **Use guided rehearsal**. It also works from static files
(`cd frontend/public && python3 -m http.server 8000`).

`adviser.html?glow=events` forces the glow fallback (to check it).

## What was tested

- `npm test`: 28 tests (rules, tools, server call/chat with mocked OpenAI, existing credential API).
- Planner: old and new version driven through the same clicks (Maria's example, 6 health profiles, cover check,
  life events, cost simulator, offers); rendered HTML identical. No console errors apart from the expected
  `/api/health` 404 in static mode.
- Adviser room in static mode: full guided rehearsal, sources shown, internship changes the route to Swiss insurance;
  reload keeps the case; a case saved by the previous version loads; planner dialog opens and returns the preference;
  phone width.
- Glow: analyser lights the tile with a test tone and turns off in silence; the event fallback toggles.
- Docker: `docker compose up --build` (backend and frontend); `/api/health`, the adviser page and the shared files answer through nginx.

**Not tested** (no API key on the build machine): the live call and the live chat against OpenAI, the glow during a
real call, Safari and Firefox.

## Open items (in priority order)

1. Run the live call with a key: greeting and name question, tool calls fill the shared screen, sources appear,
   glow on both tiles, `?glow=events` fallback, chat "I've just started an internship in Zurich" → work updates and
   route changes with source.
2. Tune the prompt in `backend/src/adviser.js` with Nicolas or Alexandra playing a fictional case (pace, length,
   when Mila calls tools, how she says "this needs checking").
3. Rehearse the demo script below twice, once with the guided rehearsal as the fallback.
4. Merge `feature/live-ai-adviser` into `main` after the group has seen it.

## Demo script (about 2 minutes)

1. Planner → **Talk to your adviser** → **Start AI call**. Mila greets and asks the name.
2. "I'm Luca, I have an EHIC from Italy and I work Saturdays in Milan." Mila asks whether any work happens in
   Switzerland. "Only in Milan." Then programme, canton, dates (1 Sep 2028 to 28 Feb 2029).
3. Mila explains the EHIC exemption route with documents and the deadline; the source shows under the message.
4. "My longest trip is 31 days." Over the sample policy's limit.
5. "Lowest price." Offers on the shared screen.
6. "Can you draft my enquiry?" Draft on the shared screen; review it.
7. **End call.** In the chat: "I've just started an internship in Zurich." Work changes to *Working in Switzerland*;
   the health route changes to Swiss health insurance, with source.

**Venue fallback:** if the network or the key fails, click **Use guided rehearsal** and click through the suggested
replies: same story, same rules, no network.

## Production notes

- Case data, messages and (in calls) microphone audio go to OpenAI. A real product needs a data-processing
  agreement, consent, retention rules and EU/Swiss data-protection review.
- Mila informs and prepares; she is not a licensed insurance intermediary. Recommending or arranging real policies
  would need FINMA intermediary registration and its information duties.
- The rules are a snapshot of the published UZH, FOPH and SVA Zurich requirements and the fictional catalogue; they
  need an owner and a review date.
