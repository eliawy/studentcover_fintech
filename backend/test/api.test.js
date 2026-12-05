const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

process.env.ISSUER_KEY_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sc-")), "key.json");
const { createServer } = require("../src/server");

let server, base;
const post = (p, body) => fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const maria = { givenName: "Maria", familyName: "Rossi", dateOfBirth: "2004-05-16", institution: "University of Zurich", programme: "Exchange", enrolmentStatus: "Enrolled", studyEnd: "2029-02-28", matriculationNumber: "99-123-456", nationality: "Italian", homeAddress: "Via Roma 12, 20121 Milano" };
const fieldsOf = (token) => token.split("~").slice(1).filter(Boolean);
const nameOf = (d) => JSON.parse(Buffer.from(d, "base64url").toString())[1];

test.before(async () => { server = await createServer(); await new Promise((r) => server.listen(0, r)); base = "http://127.0.0.1:" + server.address().port; });
test.after(() => server.close());

test("issue, present a subset, verify", async () => {
  const { token } = await (await post("/api/issue", { ...maria, evil: "x" })).json();
  assert.equal(fieldsOf(token).length, 10, "unknown fields are not signed");
  const subset = token.split("~")[0] + "~" + fieldsOf(token).filter((d) => ["givenName", "familyName", "institution"].includes(nameOf(d))).join("~") + "~";
  const r = await (await post("/api/verify", { token: subset })).json();
  assert.equal(r.valid, true);
  assert.deepEqual(Object.keys(r.claims).sort(), ["familyName", "givenName", "institution"]);
  assert.equal(r.hidden, 7);
});

test("tampering and forged fields are detected", async () => {
  const { token } = await (await post("/api/issue", maria)).json();
  const [jwt, ...discs] = token.split("~");
  const [h, p, s] = jwt.split(".");
  const payload = JSON.parse(Buffer.from(p, "base64url").toString()); payload.exp += 99999999;
  const forged = [h, Buffer.from(JSON.stringify(payload)).toString("base64url"), s].join(".") + "~" + discs.join("~");
  const r1 = await (await post("/api/verify", { token: forged })).json();
  assert.equal(r1.valid, false);
  assert.equal(r1.checks[1].ok, false);

  const fake = Buffer.from(JSON.stringify(["salt", "enrolmentStatus", "Exmatriculated"])).toString("base64url");
  const r2 = await (await post("/api/verify", { token: jwt + "~" + fake + "~" })).json();
  assert.equal(r2.valid, false);
  assert.equal(r2.checks[3].ok, false);
});

test("a token from another issuer key is rejected", async () => {
  // A second server instance has its own freshly generated key.
  const other = path.join(path.dirname(process.env.ISSUER_KEY_FILE), "other.json");
  const { loadIssuer } = require("../src/credential");
  const config = { ...require("../src/config"), keyFile: other };
  const foreign = await loadIssuer(config);
  const { token } = await foreign.issue(maria);
  const r = await (await post("/api/verify", { token })).json();
  assert.equal(r.valid, false);
});

test("bad input and unknown routes", async () => {
  assert.equal((await post("/api/issue", { givenName: "x" })).status, 400);
  assert.equal((await post("/api/verify", {})).status, 400);
  const garbage = await (await post("/api/verify", { token: "not-a-token" })).json();
  assert.equal(garbage.valid, false);
  assert.equal((await fetch(base + "/api/nope")).status, 404);
  assert.equal((await fetch(base + "/index.html")).status, 404, "static files are off unless STATIC_DIR is set");
  const info = await (await fetch(base + "/api/issuer")).json();
  assert.equal(info.jwk.d, undefined, "private key must never be published");
});

test("partner demo HTTP handoff is local-only and exposes receipt status", async () => {
  const key = require("node:crypto").randomUUID();
  const body = { recipient: "canton", cover: "foreign-statutory", work: "no", enrolment: "not-ready", approved: true, signature: "sample", profile: "nicolas", key };
  const send = (b, origin) => fetch(base + "/api/partner-sandbox", { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(b) });
  assert.equal((await send(body, "https://example.test")).status, 403);
  assert.equal((await send({ ...body, transcript: "private" }, base)).status, 400);
  const response = await send(body, base);
  assert.equal(response.status, 201);
  const receipt = await response.json();
  assert.equal(receipt.status, "received");
  assert.equal(receipt.confirmsCoverage, false);
  assert.equal((await send(body, base)).status, 200);
  assert.equal((await (await fetch(base + "/api/partner-sandbox/" + receipt.id)).json()).id, receipt.id);
  const evidence = await fetch(base + "/api/partner-sandbox/" + receipt.id + "/evidence", {
    method: "POST", headers: { "Content-Type": "application/json", Origin: base },
    body: JSON.stringify({ approved: true, evidence: "demo-enrolment" })
  });
  assert.equal(evidence.status, 409, "proof cannot be sent before the partner asks");
});
