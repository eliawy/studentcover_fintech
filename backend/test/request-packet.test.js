const { test } = require("node:test");
const assert = require("node:assert/strict");
const { packet, pdf } = require("../../frontend/public/app/request-packet");
test("review packet makes a valid ASCII PDF with a fictional mailbox and signature", () => {
  const key = "12345678-1234-4321-8321-123456789abc";
  const data = packet({ recipient: "canton", cover: "foreign-statutory", work: "no", enrolment: "not-ready", name: "Private name" }, key, true, true);
  assert.equal(data.mailbox, "nicolas.case-12345678@studentcover.invalid");
  const output = pdf(data);
  assert.match(output, /^%PDF-1\.4/);
  assert.match(output, /cm 0\.10 0\.19 0\.37 RG 1 J 1 j 1\.45 w/);
  assert.doesNotMatch(pdf(packet({recipient:"canton"}, key, true, false)), /1 J 1 j 1\.45 w/);
  assert.match(output, /Nicolas \\\(demo signature\\\)/);
  assert.doesNotMatch(output, /Private name/);
  assert.equal(output.slice(Number(/startxref\n(\d+)/.exec(output)[1]), -1).slice(0, 4), "xref");
  assert.doesNotMatch(packet({ recipient: "insurer" }, key, false, false).distinction, /exemption/);
});

test("planner handoff shares only the reviewed cover, work and canton categories", () => {
  const { fromPlanner, validatePlannerFields } = require("../../frontend/public/app/request-packet");
  const p = { first: "Private", email: "private@example.org", policy: "EU/EFTA/UK state insurance (EHIC or GHIC)", work: "Working in Switzerland", remoteWork: "Yes", home: "Another canton" };
  assert.deepEqual(fromPlanner(p), { cover: "foreign-statutory", work: "mixed", residence: "other" });
  assert.deepEqual(validatePlannerFields({cover: "other policy", work: "full transcript", residence: "street address"}), {cover: "unknown", work: "unknown", residence: "unknown"});
  assert.equal(fromPlanner({work: "Working in Switzerland", remoteWork: "Not sure"}).work, "unknown");
});

test("recipient packets distinguish missing evidence and enquiries from official documents", () => {
  const key = "12345678-1234-4321-8321-123456789abc";
  const signed = packet({recipient:"canton", cover:"foreign-statutory", work:"no", enrolment:"available", name:"private"}, key, true, true, null, new Date("2028-09-04T09:00:00Z"));
  assert.equal(signed.caseReference, "12345678");
  assert.match(signed.signatureDate, /^04 Sep(?:t)? 2028$/);
  assert.match(pdf(signed), /EHIC front and back/);
  assert.match(pdf(signed), /Available, not attached/);
  assert.doesNotMatch(pdf(signed), /\(private\)/);
  const unsigned = packet({recipient:"helsana", cover:"foreign-statutory"}, key, false, false);
  assert.match(pdf(unsigned), /Requested start date/);
  assert.match(pdf(unsigned), /Signature pending/);
  assert.doesNotMatch(pdf(unsigned), /EHIC front and back/);
});

test("built-in enrolment attachment is a readable fictional PDF and is labelled in the cover letter", () => {
  const { enrolmentSample, enrolmentPdf } = require("../../frontend/public/app/request-packet");
  assert.equal(enrolmentSample.id, "demo-enrolment");
  const attachment = enrolmentPdf(true);
  assert.match(attachment, /^%PDF-1\.4/);
  assert.match(attachment, /Example University/);
  assert.match(attachment, /does not verify enrolment/);
  assert.doesNotMatch(enrolmentPdf(false), /Nicolas/);
  const cover = pdf(packet({recipient:"canton", cover:"foreign-statutory", enrolment:"sample-attached"}, null, true, false));
  assert.match(cover, /Sample certificate attached; not verified/);
});
