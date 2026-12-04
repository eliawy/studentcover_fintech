const { test } = require("node:test");
const assert = require("node:assert/strict");
const { build } = require("../../frontend/public/app/nicolas-demo.js");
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
