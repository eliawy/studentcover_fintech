# StudentCover AI Adviser — design (short, revised)

Date: 3 Dec 2026 (revised 17:30 after Elia's branch) · Owners: Mike (Thu/Fri), Elia (weekend) · Deadline: 9 Dec presentation
Builds on: branch `feature/live-ai-adviser` (Elia, 5 commits, 3 Dec)

## Why
The prototype was a form plus a signed enrolment certificate. The group wants a clearer USP over comparison
and information platforms: an adviser that asks about *this* student's situation, handles the regulatory
branching (health-insurance obligation, EHIC exemption, work in Switzerland, canton) for them, remembers them,
and prepares the paperwork. Demo: a call with a real exchange student (Nicolas or Alexandra) as a fictional
case, then a follow-up chat ("I've just started an internship in Zurich — does that affect my coverage?").

## What already exists (Elia's branch)
- Live voice call: browser ↔ OpenAI Realtime over WebRTC (`gpt-realtime-2.1`), server creates the call with the
  key (`POST /api/adviser`, localhost only). Interruptible, live transcripts.
- Follow-up chat (`POST /api/adviser/chat`, `gpt-4.1-mini`, Responses API) sharing case and recent history.
- Shared screen (plan fields work/trip/priority/activities/existing), editable enquiry draft, guided rehearsal
  (scripted, no key), saved in localStorage, opened as a dialog from the planner. 7 tests pass.
- Gaps: no grounding (rules and prices are text in the prompt; only tool is `update_plan` with free text),
  health-insurance logic not used, case fixed to Maria, no adviser picture.

## Goals
- Ground both the call and the chat in StudentCover's rule code via tools; show the source under rule answers.
- Cover the health-insurance questions (home insurance, paid work in Switzerland, programme, canton, dates).
- Case not fixed to Maria: the adviser asks the student's name; demo student is fictional.
- Call view like a video call: adviser tile ("Mila", still illustrated portrait) and student tile; the tile of
  whoever is speaking gets a soft glow that pulses with their voice level. Live captions. No moving mouth.
- Guided rehearsal follows the same health-insurance story using the same rules.

## Non-goals
- HeyGen (TTS or LiveAvatar), lip-sync, video. Realtime voice already speaks.
- Real insurers or authorities, accounts, server-side storage, running the live AI outside localhost.

## Anti-goals
- The AI states a Swiss rule, deadline, price or policy term that did not come from a tool result.
- A moving/animated face (looks uncanny).
- Demo depends on venue network with no fallback (guided rehearsal must cover the whole story).
- It presents itself as a licensed insurance intermediary. It informs and prepares; the student and the authority decide.

## Approaches considered
- Avatar: (a) moving mouth driven by audio level — rejected, looks creepy; **(b) still portrait + active-speaker
  glow (chosen)**; (c) abstract voice orb; (d) sound bars.
- Voice: HeyGen TTS turns (earlier plan) — superseded by Elia's Realtime call (natural, interruptible).
- Grounding: rules as prompt text (current) vs **rules as tools (chosen)**.

## Design
- `frontend/public/shared/rules.js` (UMD, browser + Node): rule logic moved out of `app/app.js`
  (health route, cover check, life events, cost simulator, plan comparison, dates) + sample travel policy check.
- `frontend/public/shared/adviser-tools.js` (UMD): case schema, tool definitions, `runTool`. Same tools for both
  transports: the Realtime call executes them in the browser (data channel), the chat executes them on the server.
- Tools: `update_case` (validated fields), `health_route`, `cover_check`, `life_event`, `trip_check`,
  `compare_offers`, `simulate_costs`, `exemption_pack`, `draft_enquiry`.
- Prompt: fixed facts removed; "only from tool results"; information not advice; one question at a time.
- Chat: Responses API with function tools, server loop (max 5 rounds), returns `{reply, updates, sources}`.
- Docker: backend image includes `shared/` so `server.js` keeps starting (live AI stays localhost-only).

## Left to the builder
Prompt wording, portrait drawing, glow styling, rehearsal lines, demo script.
