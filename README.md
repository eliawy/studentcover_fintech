# StudentCover (seminar prototype)

Fictional demo for the UZH course *FinTech & InsurTech*: an embedded onboarding step for international students
in Switzerland. The university portal issues a **signed enrolment certificate** to the student. The student shows
**only the fields a recipient needs** (SVA Zurich, an insurer), the recipient checks the signature, and StudentCover
prepares the application pack (documents checklist, calendar reminders, email draft, cover sheet).

Everything in it is fictional. No real university, authority or insurer is involved, and no real personal data should be entered.

## Folder structure

```
studentcover_fintech/
├── docker-compose.yml        starts frontend + backend
├── .env.example              optional settings (copy to .env)
├── frontend/
│   ├── Dockerfile            nginx that serves public/ and forwards /api to the backend
│   ├── nginx.conf
│   └── public/
│       ├── index.html        redirects to portal/
│       ├── portal/           the fictional university portal (issues the certificate)
│       ├── app/              the StudentCover app (wallet, sharing, application pack, health-insurance guidance)
│       └── shared/
│           ├── api.js        uses the backend if it is running, otherwise the in-browser demo
│           ├── credential.js in-browser demo issuer/verifier (fallback only, published demo keys)
│           ├── rules.js      rule logic shared by planner, adviser call and adviser chat
│           └── adviser-tools.js  adviser case and tools (browser and server)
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

## Demo walkthrough (about 2 minutes)

1. Open the portal. Pick the campus (UZH or ETH) in the top right.
2. Click **Get my certificate**. The university signs a certificate for the student (Maria Rossi).
3. Click **Plan my semester**. The certificate travels in the link fragment (`#wallet=...`), which browsers never send to a server.
4. In StudentCover click **Use Maria's example**, tick the confirmation box and build the comparison.
5. Scroll to **Arrival autopilot**. Choose a recipient, click **Share these fields**. The recipient receives only
   the listed fields, and the checks show issuer, signature, expiry and that every shared field was signed.
6. Click **Try to tamper with it**. The signature check fails.
7. **Prepare my application** gives the calendar file (.ics), an email draft and a cover sheet with the consent record.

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

- The Docker setup (`docker-compose.yml`, both Dockerfiles, `nginx.conf`) was run with `docker compose up --build` on 3 Dec 2026
  (health check, planner and adviser files). The backend, the tests and the browser flow in all three modes were run.
- Section 5 of the thesis text was written against the earlier flat file layout and may need its file names updated by whoever owns it.

## Run the live AI adviser

See `HANDOFF.md` for the full handover and demo script.

Use Node 22.9 or later and Chrome. From the repository root, copy `.env.example` to `.env`, set `OPENAI_API_KEY` in that file, and run `npm start`. No package installation is required. Open the adviser URL printed by the server (with the example configuration http://127.0.0.1:8088/app/adviser.html), or use **Talk to your adviser** in the planner. The local presenter server binds to loopback, and the live routes only answer on localhost. The Docker setup and static files support the guided rehearsal.

Choose **Start AI call**, allow microphone access, and speak normally. Mila, the fictional StudentCover adviser, asks your name, your home health insurance, any paid work in Switzerland (including internships and part-time jobs), programme, canton and dates, then travel and preferences. The tile of whoever is speaking glows. Every rule, deadline and price she states comes from StudentCover's rule tools (`frontend/public/shared/rules.js` and `adviser-tools.js`), the same code the planner uses; messages that used a rule show its source. Each rule she uses appears as a card under her message; tick items off on the cards, and when you reopen the room she welcomes you back with what is still open. **Take this to my planner** fills the planner from the conversation. End the call to continue by text in the follow-up chat. **Use guided rehearsal** runs a scripted story with the same rules and needs no key or network.

| Variable | Default | Meaning |
|---|---|---|
| `OPENAI_API_KEY` | empty | enables the live call and chat (server only) |
| `OPENAI_REALTIME_MODEL` | `gpt-realtime-2.1` | voice call model |
| `OPENAI_CHAT_MODEL` | `gpt-4.1-mini` | follow-up chat model |

If the microphone prompt is blocked, enable microphone permission for the local site in the browser and operating system. If voice or chat reports a provider error, check the project's key, quota and access to the model IDs in `.env`, then restart. `adviser.html?glow=events` forces the speaking-glow fallback.

Run `npm test` for the rule, tool, adviser and credential tests. Tests mock OpenAI.

**Production notes.** Live mode sends audio, messages and case details to OpenAI and uses your project's quota; a real product needs consent, a data-processing agreement and a data-protection review. Mila informs and prepares; she is not a licensed insurance intermediary, and the student and the authority or insurer decide. Use fictional students only.
