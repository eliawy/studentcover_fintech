const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../../frontend/public/shared/rules.js");

test("health routes", () => {
  assert.equal(R.healthRoute({policy: R.POLICY.ehic, work: "Working in Switzerland"}).id, "swiss");
  assert.equal(R.healthRoute({policy: R.POLICY.ehic, level: "PhD"}).id, "swiss");
  assert.equal(R.healthRoute({policy: R.POLICY.ehic, work: "No Swiss employment"}).docs.length, 2);
  assert.equal(R.healthRoute({policy: R.POLICY.priv}).docs.length, 3);
  assert.equal(R.healthRoute({policy: R.POLICY.none}).id, "none");
  assert.equal(R.healthRoute({}).id, "unsure");
});
test("dates", () => {
  assert.equal(R.addMonths("2028-01-31", 1), "2028-02-29");
  assert.equal(R.billingMonths("2028-09-01", "2029-02-28"), 6);
  assert.equal(R.exemptionDeadline("2028-09-01"), "2028-12-01");
});
test("cost simulator", () => {
  assert.deepEqual(R.simulateCosts({cost: 6000, days: 3, under25: true}).rows[0], {franchise: 300, yourCost: 870, worstCase: 1000});
  assert.equal(R.simulateCosts({cost: 6000, days: 3, under25: false}).rows[0].yourCost, 915);
});
test("plan comparison matches the adviser's liability example", () => {
  const base = {needs: ["Liability"], arrival: "2028-09-01", departure: "2029-02-28"};
  const p = R.comparePlans({...base, priority: "price"});
  assert.deepEqual(p.ranked.map(r => [r.route, r.stay]), [["Separate", 41], ["Bundle", 53], ["Plus", 71]]);
  assert.equal(R.comparePlans({...base, priority: "deductible"}).best, "Plus");
  const two = R.comparePlans({needs: ["Liability", "Travel"], arrival: base.arrival, departure: base.departure, priority: "contact"});
  assert.equal(two.best, "Bundle");
});
test("cover check and pack", () => {
  const ehic = {policy: R.POLICY.ehic, work: "No Swiss employment"};
  assert.equal(R.coverCheck(ehic, {travelOnly: true, docs: {}}).level, "red");
  assert.equal(R.coverCheck(ehic, {docs: {}, hasCertificate: true}).docsLeft, 1);
  assert.equal(R.packDocs({policy: R.POLICY.none}).length, 2);
});
test("trip check", () => {
  assert.equal(R.tripCheck(30).fits, true);
  assert.equal(R.tripCheck(31).fits, false);
});
