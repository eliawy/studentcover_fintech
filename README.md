# StudentCover (seminar prototype)

Fictional demo for the UZH course *FinTech & InsurTech*: an embedded onboarding step for international students
in Switzerland. The university portal issues a **signed enrolment certificate** to the student. The student shows
**only the fields a recipient needs** (SVA Zurich, an insurer), the recipient checks the signature, and StudentCover
prepares the application pack (documents checklist, calendar reminders, email draft, cover sheet).

Everything in it is fictional. No real university, authority or insurer is involved, and no real personal data should be entered.

## Try it online (GitHub Pages)

The whole frontend works as static files, so it can be hosted on GitHub Pages and shared as a link.
The start page (`index.html`) links to three things:

- **Your own case** (`app/open.html`): the full app in the look of the Nicolas demo, for any student. Adviser (voice, chat or
  guided questions), plan, prepared application, comparisons, inbox with simulated replies, and documents.
- **Nicolas’s case** (`app/case.html`): the scripted presentation flow.
- **University portal** (`portal/index.html`): the signed enrolment certificate concept.

**AI key.** Voice and free chat need an OpenAI API key. There is no server: each visitor pastes their own key in the
app’s **Settings**. The key stays in that browser (forgotten when the tab closes unless “Remember on this device” is ticked)
and is sent only to `api.openai.com`. The browser mints a short-lived client secret for the voice call. Without a key,
**Guided questions** and **fill in an example student** run the complete flow. Never commit a key to this repository.

**Publish.** `.github/workflows/pages.yml` deploys `frontend/public` on every push to `studentcover/adaptive-intake` or `main`.
One-time setup in the repository: *Settings → Pages → Build and deployment → Source: GitHub Actions*. If the deployment is
rejected for the branch, open *Settings → Environments → github-pages* and allow `studentcover/adaptive-intake`
(by default only the default branch may deploy). The site is then at `https://<user>.github.io/studentcover_fintech/`.

**For the professor.** Open the link, choose *Your own case*, then either click *Settings* and paste an OpenAI key
(a key with a spending limit, revoked afterwards; a consultation costs cents) or choose *Guided questions*.
Chrome or Edge is recommended for voice.

### How “Your own case” decides

The rules in `app/open-rules.js` follow the research in the project folder (BAG, Canton of Zurich, SVA Zürich,
Gemeinsame Einrichtung KVG), simplified:

| Situation | Route |
|---|---|
| Stay under 3 months, no job | No Swiss insurance needed |
| EU/EFTA, statutory insurance (EHIC), no job | Exemption with EHIC (SVA Zürich) |
| Germany, France, Italy or Austria, statutory, with a job | Exemption under the option right |
| Other EU/EFTA or non-EU, with a job | Swiss basic insurance |
| Private or non-EU insurance, no job | Exemption only if equivalent (Form A) |
| No insurance | Swiss basic insurance within 3 months |
| Not sure | Check the insurance card first |

Deadline: three months after arrival, or after the start of a job reported later. Living in another canton changes the
authority. Liability, mountain-rescue, travel, permit and accident items are added when they apply. A change reported in the
inbox chat (for example a new job) recomputes the route and, if it changed, replaces the earlier application.
Insurers, premiums and replies are fictional. Tests: `backend/test/open-rules.test.js`.

## Folder structure

```
studentcover_fintech/
├── docker-compose.yml        starts frontend + backend
├── .env.example              optional settings (copy to .env)
├── frontend/
│   ├── Dockerfile            nginx that serves public/ and forwards /api to the backend
│   ├── nginx.conf
│   └── public/
│       ├── index.html        start page with links to the three parts
│       ├── portal/           the fictional university portal (issues the certificate)
│       ├── app/              the StudentCover app (open.html: your own case, case.html: presentation flow) (wallet, sharing, application pack, health-insurance guidance)
│       └── shared/
│           ├── api.js        uses the backend if it is running, otherwise the in-browser demo
│           └── credential.js in-browser demo issuer/verifier (fallback only, published demo keys)
└── backend/
    ├── Dockerfile
    ├── package.json          no dependencies; Node 20+ only
    ├── src/
    │   ├── server.js         HTTP API (+ optional static file serving)
    │   ├── credential.js     issues and verifies the certificate (ES256, selective disclosure)
    │   └── config.js         environment variables
    └── test/api.test.js
```

## Run it

### Option A: Docker (recommended)

Needs Docker with the Compose plugin.

```bash
docker compose up --build
```

Open **http://localhost:8088**. Stop with `Ctrl+C`; `docker compose down` removes the containers
(add `-v` to also delete the signing key volume). To use another port: `PORT=9000 docker compose up --build`.

### Option B: Node without Docker

Needs Node 20 or newer (check with `node -v`). From the repository root:

```bash
cd backend
STATIC_DIR=../frontend/public npm start
```

Open **http://localhost:3000**. On Windows PowerShell:
`$env:STATIC_DIR="../frontend/public"; npm start`.
The signing key is created in `backend/data/` on first start (git-ignored).

### Option C: no backend at all

```bash
cd frontend/public
python3 -m http.server 8000
```

Open **http://localhost:8000**. (Opening `frontend/public/index.html` directly from disk also works.)
The app detects that there is no server and falls back to the in-browser demo, so the whole flow still works.
The wallet card shows the issuer name, which tells you which mode you are in:
*"Fictional demo university"* = the backend signed it, *"Fictional demo issuer"* = the in-browser fallback.

## Presentation flow: Nicolas’s case (about 4 minutes)

Start the server (`npm start`) and open **http://127.0.0.1:8088/app/case.html** in Chrome. Allow the microphone once.

1. **Adviser:** click *Start consultation*. Nicolas answers the first questions out loud; Chrome transcribes them. Press <kbd>Space</kbd> to insert his prepared answer if speech recognition misses it. Click *Complete with my profile answers* (or press <kbd>S</kbd>) to finish the rest.
2. **My plan:** five prepared items from one conversation (SVA application, liability and household, ski weekend, deadline with calendar file, student-job reminder).
3. **My plan → Compare offers:** four fictional insurers for liability and household; choose one, see what is shared, consent and send through the simulated partner channel.
4. **Requests:** check the answers prepared in SVA’s step order, upload the missing enrolment confirmation, open the **pre-flight sheet (PDF)**, then **Review and open SVA form**. SVA accepts applications only through its own online form, so the student fills it in and submits it there, then clicks **I’ve submitted it**.
5. **Inbox:** SVA’s confirmation email (forwarded by the student’s email) arrives after a few seconds; the insurer’s reply comes through the partner channel. Press <kbd>T</kbd> to jump three weeks ahead: the decision letter arrives in German with a plain-English explanation.
6. **Ask about your case:** “Until when is my exemption valid?”, then “I’m starting a student job”. The adviser asks two questions and prepares an update for SVA with only the changed fields and the employment contract.

Other shortcuts: <kbd>1</kbd>–<kbd>5</kbd> switch views, <kbd>?</kbd> shows the shortcuts, <kbd>Shift</kbd>+<kbd>R</kbd> resets the case. Everything runs in the browser; sending, replies and decisions are scripted for the presentation and reach no real authority or insurer.

## Demo walkthrough (about 2 minutes)

1. Open the portal. Pick the campus (UZH or ETH) in the top right.
2. Click **Get my certificate**. The university signs a certificate for the student (Maria Rossi).
3. Click **Plan my semester**. The certificate travels in the link fragment (`#wallet=...`), which browsers never send to a server.
4. In StudentCover click **Use Maria's example**, tick the confirmation box and build the comparison.
5. Scroll to **Arrival autopilot**. Choose a recipient, click **Share these fields**. The recipient receives only
   the listed fields, and the checks show issuer, signature, expiry and that every shared field was signed.
6. Click **Try to tamper with it**. The signature check fails.
7. **Prepare my application** gives the calendar file (.ics), an email draft and a cover sheet with the consent record.

### After the adviser: local partner sandbox

In **Your adviser room**, choose **Review this discussion**, then **Review a partner enquiry**. Review the four fictional choices, approve them explicitly, and send a local demo enquiry. The cantonal and insurer recipients return different prompts. Received is a receipt, not approval or cover. Status refreshes once after a short delay. The conversation, draft, documents and identifiers are not included in the outbound packet. There is no external integration. Entries are in memory for up to 30 minutes and disappear on restart. A live pilot still needs a partner-approved test endpoint, agreement on fields and statuses, and consent/security review.

### Nicolas rehearsal and integration decision

In the adviser, select **Finish with Nicolas’s demo case**. It uses a complete fictional set of answers and starts at review without a paid call. The current conversation stays separate. **Preview what would be sent** shows the recipient and sample fields. Approve them to get a local receipt. Check the timeline for **Action required**, send the **sample proof marker**, and see **Under review**. The names SVA Zürich, CSS and Techniker Krankenkasse are real-world examples; they are not connected to or endorsing StudentCover. The sample case does not use Nicolas’s real policy. Neither the German policy nor a Swiss exemption is verified. Receipts remain available in this browser session while the local server retains them (up to 30 minutes); this is not a durable policy system.

For a first real pilot, start with one reviewed PDF/document pack that the student submits through the official channel. Let them record the official reference and mark the status as user-reported. Do not email or upload documents automatically. A later partner integration should send approved structured fields plus only requested evidence through the partner’s agreed interface, and ingest authenticated status updates linked to the partner reference. Do not infer policy activation or exemption from a receipt. Real integration requires agreement on the recipient, fields, evidence, status meanings, consent, retention and access.

## API

| Method and path | Purpose |
|---|---|
| `GET /api/health` | `{ok, issuer}`; the frontend uses this to detect the backend |
| `GET /api/issuer` | public key of the issuer (the private key is never exposed) |
| `POST /api/issue` | body: `givenName, familyName, dateOfBirth, institution, programme, enrolmentStatus, studyEnd, matriculationNumber, nationality, homeAddress` (only these are signed). Returns `{token, expires}` |
| `POST /api/verify` | body: `{token}`. Returns `{valid, checks[], claims, hidden, issuer, expires}` |

Quick check: `curl http://localhost:8088/api/health`

## Tests

```bash
cd backend && npm test
```

Covers issuing, presenting a subset, tamper detection, forged fields, a token from a different key, and bad input.

## Settings

All optional, see `.env.example`.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8088` (compose) / `3000` (Node) | port you open in the browser |
| `ISSUER_NAME` | Fictional demo university (not a real issuer) | name shown as signer |
| `CREDENTIAL_VALID_DAYS` | `30` | certificate lifetime |
| `ISSUER_KEY_FILE` | `/data/issuer-key.json` (Docker), `./data/issuer-key.json` (Node) | where the signing key is stored |
| `STATIC_DIR` | empty | serve the frontend from the backend (Option B) |

## What is demo and what would be production

- `POST /api/issue` is open on purpose, because the portal here is the "university". In production only the
  university's own system may issue, after it has authenticated the student. Anyone who can reach this demo can mint certificates.
- `POST /api/verify` plays the recipient's own verifier. In production SVA or the insurer would run it themselves.
- The certificate token is kept in the student's browser (session storage) and in the link. A real product would
  let the student keep it in the app, in email or as a QR code on the enrolment confirmation.
- Keys: the key is generated on first start and kept in a Docker volume. Production would use an HSM or a secrets manager and key rotation.
- If a university does not cooperate, the fallback in the concept is that the student uploads the enrolment
  confirmation they already receive. That path is not built.
- The Swiss e-ID (swiyu) is deliberately not used: international students do not have a Swiss ID or permit before arrival.
- The letter decoder in the toolkit is a keyword glossary, not a translator.

## Troubleshooting

| Problem | Fix |
|---|---|
| `docker: command not found` | install Docker Desktop, or use Option B |
| `port is already allocated` | `PORT=9000 docker compose up --build` |
| Page loads but the issuer name says "Fictional demo issuer" | the backend is not reachable; check `docker compose ps` and `curl localhost:8088/api/health` |
| Old certificate is rejected after `docker compose down -v` | the signing key was recreated; click **Get my certificate** again |
| Cryptography error message | open the page over `http://localhost` or https (browsers block it on other plain-http hosts) |

## Known gaps

- The Docker setup (`docker-compose.yml`, both Dockerfiles, `nginx.conf`) was written but **not run** on the machine it was
  authored on, which had no Docker. The backend, the tests and the browser flow in all three modes were run.
- Section 5 of the thesis text was written against the earlier flat file layout and may need its file names updated by whoever owns it.

## Run the live AI adviser

Use Node 22.9 or later. From the repository root, copy `.env.example` to `.env`, set `OPENAI_API_KEY` in that file, and run `npm start`. No package installation is required. Open the adviser URL printed by the server. With the example configuration it is http://127.0.0.1:8088/app/adviser.html. The planner also has a **Talk to your adviser** button. The local presenter server binds to loopback. The existing Docker setup and static files support the guided rehearsal.

Choose **Start AI call**, allow microphone access, and speak normally. The browser exchanges audio over WebRTC with OpenAI. Type or speak during the call, mute the microphone, or choose **End call** to continue by text. AI follow-up chat uses the saved case and recent transcript and can correct facts, compare fictional offers and revise a draft. The shared screen updates as confirmed facts arrive. Use **Return to planner** inside the adviser opened from the planner to apply a recognised comparison preference. Real insurer requests are outside this classroom demo.

For the presentation, mention a Saturday job in Milan, describe a 31-day leisure trip, and ask about a lower deductible. Ask for an enquiry draft. End the call and type “I now have an internship in Zurich.” Check the updated employment entry and ask for a revised draft. Review and save it. The conversation and plan are saved in this browser on this origin. **Clear saved case** resets both. Use a fictional student. Live mode sends audio, messages and recent case context to OpenAI and uses your project's API quota. The API key stays on the server.

If the microphone prompt is blocked, enable microphone permission for the local site in the browser and operating system. If voice or chat reports a provider error, check the project's key, quota and access to the model IDs in `.env`, then restart. **Use guided rehearsal** explicitly selects the key-free scripted mode.

Run `npm test` for the backend and adviser tests. Tests mock OpenAI. To verify actual audio, open the local URL, start a call, listen for a greeting, interrupt with a question, confirm the shared screen changes, and continue the same topic by text after ending the call.

## After the call: Coverage review

End a connected call to open the Coverage review automatically. In Guided
rehearsal or chat, take a turn and choose **Review this discussion**. The panel
separates student-reported information, things to check against actual wording,
and concrete next steps. The sample trip-length check links back to the fictional
policy, and does not confirm actual coverage. Follow-up prompts open in the text
box for review before sending. The summary updates when captured facts change
and can be downloaded as text. A changed case fact invalidates any old advice
enquiry draft; draft a new one before sending it yourself.

The summary is computed locally; finishing a call does not make another AI
request. Case data stays in the same browser/origin unless explicitly cleared.
Active live calls and live chat still use the provider as described above.


### Two ways to start a plan

Open the planner and choose **Start your plan**. The form reveals questions about paid work and cross-border work, existing policy dates, shared housing and planned travel as applicable. Work abroad and unresolved work details lead to a confirmation step, never a coverage decision. Reported facts remain distinct from policy evidence.

Alternatively open the adviser by call or chat, then choose **Use adviser notes in the form**. Only blank fields receive applicable notes; existing answers stay as entered. Review work and insurance choices yourself before continuing. No information is sent to a recipient in either path. Support chat uses local scripted help. Insurer replies and their notifications are simulated.
