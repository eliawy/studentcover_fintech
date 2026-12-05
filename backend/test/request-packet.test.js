const { test } = require("node:test");
const assert = require("node:assert/strict");
const { packet, pdf } = require("../../frontend/public/app/request-packet");
test("review packet makes a valid ASCII PDF with a fictional mailbox and signature", () => {
  const key = "12345678-1234-4321-8321-123456789abc";
  const data = packet({ recipient: "canton", cover: "foreign-statutory", work: "no", enrolment: "not-ready", name: "Private name" }, key, true, true);
  assert.equal(data.mailbox, "nicolas.case-12345678@studentcover.invalid");
  const output = pdf(data);
  assert.match(output, /^%PDF-1\.4/);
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
