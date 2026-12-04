const { test } = require("node:test");
const assert = require("node:assert/strict");
const { build, partnerDraft } = require("../../frontend/public/app/nicolas-demo.js");
const { build: review } = require("../../frontend/public/app/coverage-review.js");

test("the completed fictional case has all adviser fields but no verified cover", () => {
  const demo = build(1000);
  assert.equal(demo.reviewAt, 1000);
  assert.equal(demo.nicolasDemo, true);
  for (const key of ["work", "existing", "trip", "activities", "priority", "draft"]) assert.ok(demo[key]);
  assert.match(demo.history[0][1], /fictional/i);
  assert.notEqual(demo.history, build().history);
  const result = review(demo);
  assert.match(JSON.stringify(result), /not verified|reported/i);
  assert.doesNotMatch(demo.draft, /exemption approved|definitely covered/i);
});


test("the fictional partner draft contains only allowlisted sample fields", () => {
  assert.equal(partnerDraft({ work: "No paid work reported", existing: "German statutory health insurance" }), null);
  const demo = { ...build(), name: "Never included", address: "Never included", work: "Untrusted free text" };
  assert.deepEqual(partnerDraft(demo), { recipient: "canton", cover: "foreign-statutory", work: "no", enrolment: "not-ready" });
  const first = partnerDraft(demo);
  first.work = "switzerland";
  assert.equal(partnerDraft(demo).work, "no");
});
