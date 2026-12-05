const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { createPartnerSandbox } = require("../src/partner-sandbox");
const { extractReply } = require("../src/partner-inbox");

const sample = { recipient: "canton", cover: "foreign-statutory", work: "no", enrolment: "not-ready", approved: true, signature: "sample", profile: "nicolas" };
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
  assert.match(update.mailbox, /^nicolas\.case-[0-9a-f]{8}@studentcover\.invalid$/);
  assert.equal(update.mail[0].to, update.mailbox);
  assert.deepEqual(extractReply(update.mail[0].raw), update.mail[0].extracted);
  assert.equal(update.mail[0].extracted.action, "add_enrolment");
  assert.equal(update.confirmsCoverage, false);
  assert.equal("cover" in update, false);
  assert.deepEqual(update.events.map(x => x.status), ["received", "action_required"]);
  assert.equal(update.submittedFields.cover, "foreign-statutory");
  assert.throws(() => sandbox.addEvidence(result.id, { approved: true, evidence: "demo-enrolment", document: "private PDF" }), { status: 400 });
  const proof = { approved: true, evidence: "demo-enrolment" };
  const review = sandbox.addEvidence(result.id, proof);
  assert.deepEqual(review.events.map(x => x.status), ["received", "action_required", "under_review"]);
  assert.equal(review.status, "under_review");
  assert.equal(review.mail.length, 2);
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
  for (const invalid of [null, [], { ...body, approved: false }, { ...body, signature: "real full name" }, { ...body, signature: undefined }, { ...body, transcript: "private" }, { ...body, cover: "real policy name" }]) {
    assert.throws(() => sandbox.submit(invalid), { status: 400 });
  }
});

test("reply extraction fails closed for missing, invented or incompatible statuses", () => {
  assert.equal(extractReply("Please confirm insurance"), null);
  assert.equal(extractReply("Status: coverage_granted\nNext action: none\n\nWelcome"), null);
  assert.equal(extractReply("Status: under_review\nNext action: add_enrolment\n\nSend proof"), null);
});

test("initial submission accepts only the built-in sample attachment on the exemption route", () => {
  let now = 5000;
  const sandbox = createPartnerSandbox({ now: () => now });
  const signed = { ...sample, key: randomUUID(), enrolment:"sample-attached" };
  const {result} = sandbox.submit(signed);
  assert.deepEqual(result.attachments, [{id:"demo-enrolment", verified:false}]);
  now += 5000;
  const reply = sandbox.read(result.id);
  assert.equal(reply.requestedEvidence, undefined);
  assert.equal(reply.status, "under_review");
  assert.match(reply.reviewerKey, /^[0-9a-f-]{36}$/);
  assert.throws(()=>sandbox.submit({...signed, key:randomUUID(), recipient:"insurer"}), {status:400});
});


test("a case-bound reviewer can release one simulated decision only once an SVA case is under review", () => {
  let now = 10000;
  const sandbox = createPartnerSandbox({ now: () => now });
  const first = sandbox.submit({ ...sample, key: randomUUID(), enrolment:"sample-attached" }).result;
  const second = sandbox.submit({ ...sample, key: randomUUID(), enrolment:"sample-attached" }).result;
  assert.equal(first.reviewerKey, undefined);
  const approved = { approved:true, decision:"sample-exemption-approved" };
  assert.throws(() => sandbox.decide(randomUUID(), approved), {status:404});
  now += 5000;
  const reviewing = sandbox.read(first.id);
  assert.equal(sandbox.review(reviewing.reviewerKey).reference, first.id.slice(0,8).toUpperCase());
  assert.throws(() => sandbox.decide(reviewing.reviewerKey, {...approved, approved:false}), {status:400});
  assert.equal(sandbox.decide(reviewing.reviewerKey, approved).status, "decision_available");
  assert.equal(sandbox.decide(reviewing.reviewerKey, approved).status, "decision_available");
  assert.equal(sandbox.read(second.id).status, "under_review");
  const done = sandbox.read(first.id);
  assert.equal(done.events.length, 3);
  assert.equal(done.mail.length, 2);
  assert.equal(done.confirmsCoverage, false);
  assert.match(done.mail.at(-1).raw,/no legal effect/);
});
