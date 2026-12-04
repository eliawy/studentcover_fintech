const test=require("node:test");
const assert=require("node:assert/strict");
const review=require("../../frontend/public/app/coverage-review.js");

test("a blank review does not turn fictional cover into a student policy",()=>{
  const result=review.build();
  assert.deepEqual(result.reported,[]);
  assert.match(result.checks[1].label,/not recorded/);
  assert.match(review.exportText(result),/Nothing recorded yet/);
});
test("sample rule distinguishes 30 from 31 days without coverage guarantees",()=>{
  assert.match(review.build({trip:30}).checks[0].label,/duration limit only/);
  assert.match(review.build({trip:31}).checks[0].label,/exceeds/);
  assert.equal(review.build({trip:-3}).reported.length,0);
  assert.match(review.build({trip:31}).checks[0].source,/sample-travel-policy.pdf/);
});
test("reported notes and enquiry stay separate from verification or submission",()=>{
  const result=review.build({existing:"Italian travel insurance",work:"Milan on Saturdays",activities:"Skiing",draft:"Please confirm."});
  assert.equal(result.reported[0].detail,"Italian travel insurance");
  assert.ok(result.checks.some(row=>row.label.includes("employment")));
  assert.ok(result.checks.some(row=>row.label.includes("activity")));
  assert.equal(result.next[0].label,"Review your enquiry draft");
  assert.match(review.exportText(result),/Nothing has been sent/);
  assert.ok(!review.exportText(result).includes("Please confirm."));
});
