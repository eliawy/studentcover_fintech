const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { createPartnerSandbox } = require("../src/partner-sandbox");

const sample = { recipient: "canton", cover: "foreign-statutory", work: "no", enrolment: "not-ready", approved: true };
test("sandbox issues a receipt, not coverage, then adds a recipient-specific reply", () => {
  let now = 10000;
  const sandbox = createPartnerSandbox({ now: () => now });
  const body = { ...sample, key: randomUUID() };
  const { result, duplicate } = sandbox.submit(body);
  assert.equal(duplicate, false);
  assert.equal(result.status, "received");
  assert.equal(result.recipientName, "SVA Zürich");
  assert.equal(result.mode, "sandbox");
  assert.equal(result.confirmsCoverage, false);
  assert.equal(sandbox.submit(body).result.id, result.id);
  assert.throws(() => sandbox.submit({ ...body, recipient: "insurer" }), { status: 409 });
  now += 5000;
  const update = sandbox.read(result.id);
  assert.equal(update.status, "action_required");
  assert.match(update.reply, /enrolment/);
  assert.equal(update.confirmsCoverage, false);
  assert.equal("cover" in update, false);
  assert.deepEqual(update.events.map(x => x.status), ["received", "action_required"]);
  assert.equal(update.submittedFields.cover, "foreign-statutory");
  assert.throws(() => sandbox.addEvidence(result.id, { approved: true, evidence: "demo-enrolment", document: "private PDF" }), { status: 400 });
  const proof = { approved: true, evidence: "demo-enrolment" };
  const review = sandbox.addEvidence(result.id, proof);
  assert.deepEqual(review.events.map(x => x.status), ["received", "action_required", "under_review"]);
  assert.equal(review.status, "under_review");
  assert.equal(review.confirmsCoverage, false);
  assert.equal(sandbox.addEvidence(result.id, proof).events.length, 3);
  const insurer = sandbox.submit({ ...body, key: randomUUID(), recipient: "insurer" }).result;
  now += 5000;
  assert.match(sandbox.read(insurer.id).reply, /quote/);
  now += 31 * 60 * 1000;
  assert.throws(() => sandbox.read(result.id), { status: 404 });
});
test("sandbox rejects unknown fields, unapproved requests and free text", () => {
  const sandbox = createPartnerSandbox();
  const body = { ...sample, key: randomUUID() };
  for (const invalid of [null, [], { ...body, approved: false }, { ...body, transcript: "private" }, { ...body, cover: "real policy name" }]) {
    assert.throws(() => sandbox.submit(invalid), { status: 400 });
  }
});
