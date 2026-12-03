const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../../frontend/public/shared/rules.js");
const T = require("../../frontend/public/shared/adviser-tools.js");

function apply(c, field, value) {
  const r = T.runTool("update_case", {field, value}, c);
  assert.ok(!r.output.error, field + ": " + r.output.error);
  return r.case;
}
function ehicCase() {
  let c = T.blankCase();
  c = apply(c, "policy", R.POLICY.ehic);
  c = apply(c, "work", "No Swiss employment");
  c = apply(c, "arrival", "2028-09-01");
  return c;
}

test("update and route", () => {
  const r = T.runTool("health_route", {}, ehicCase());
  assert.equal(r.output.id, "ehic");
  assert.equal(r.output.deadline, "2028-12-01");
  assert.equal(r.source, R.SOURCES.health);
});

test("invalid update is rejected", () => {
  const c = ehicCase();
  const before = structuredClone(c);
  const r = T.runTool("update_case", {field: "policy", value: "EHIC"}, c);
  assert.match(r.output.error, /one of/);
  assert.deepEqual(r.case, before);
  assert.deepEqual(c, before);
  assert.match(T.runTool("update_case", {field: "departure", value: "2028-08-01"}, c).output.error, /after/);
  assert.match(T.runTool("update_case", {field: "trip", value: "0"}, c).output.error, /1/);
  assert.match(T.runTool("update_case", {field: "needs", value: "Liability, Pets"}, c).output.error, /Pets/);
  assert.match(T.runTool("update_case", {field: "history", value: "x"}, c).output.error, /field/);
  assert.match(T.runTool("update_case", null, c).output.error, /field/);
});

test("update clears the draft when work or policy changes", () => {
  let c = apply(ehicCase(), "draft", "Old draft");
  c = apply(c, "work", "Working in Switzerland");
  assert.equal(c.draft, "");
  const r = T.runTool("update_case", {field: "needs", value: "Liability, Travel"}, c);
  assert.deepEqual(r.case.needs, ["Liability", "Travel"]);
  assert.deepEqual(r.update, {field: "needs", value: "Liability, Travel"});
  assert.equal(T.runTool("update_case", {field: "trip", value: 31}, c).case.trip, 31);
});

test("life event does not change the case", () => {
  const c = ehicCase();
  const r = T.runTool("life_event", {id: "job"}, c);
  assert.equal(r.output.newRoute.id, "swiss");
  assert.equal(r.case.work, "No Swiss employment");
  assert.equal(c.work, "No Swiss employment");
  assert.match(T.runTool("life_event", {id: "lottery"}, c).output.error, /one of/);
});

test("migrates v1 case", () => {
  const m = T.migrateCase({history: [["Adviser", "Hi"]], work: "Milan job", trip: 31, priority: "Lowest price", draft: "x"});
  assert.equal(m.version, 2);
  assert.equal(m.workNote, "Milan job");
  assert.equal(m.work, "");
  assert.equal(m.trip, 31);
  assert.equal(m.priority, "Lowest price");
  assert.equal(m.draft, "x");
  assert.deepEqual(m.history, [["Adviser", "Hi"]]);
  assert.deepEqual(T.migrateCase("garbage"), T.blankCase());
  assert.deepEqual(T.migrateCase(null), T.blankCase());
  const v2 = {...T.blankCase(), name: "Luca"};
  assert.deepEqual(T.migrateCase(v2), v2);
});

test("compare needs dates", () => {
  assert.match(T.runTool("compare_offers", {}, T.blankCase()).output.error, /arrival and departure needed/);
});

test("compare matches example", () => {
  const c = apply(ehicCase(), "departure", "2029-02-28");
  const r = T.runTool("compare_offers", {priority: "price"}, c);
  assert.deepEqual(r.output.offers.map(o => o.stay), [41, 53, 71]);
  assert.equal(r.source, R.SOURCES.plans);
  const d = T.runTool("compare_offers", {}, apply(c, "priority", "Lower deductible"));
  assert.equal(d.output.offers[0].name, "Campus Plus");
});

test("other tools return rule outputs with sources", () => {
  const c = apply(ehicCase(), "departure", "2029-02-28");
  assert.equal(T.runTool("trip_check", {days: 31}, c).output.fits, false);
  assert.equal(T.runTool("trip_check", {days: 31}, c).source, R.SOURCES.travel);
  assert.equal(T.runTool("simulate_costs", {cost: 6000, days: 3, under25: true}, c).output.rows[0].yourCost, 870);
  assert.equal(T.runTool("cover_check", {travelOnly: true}, c).output.level, "red");
  const pack = T.runTool("exemption_pack", {}, c);
  assert.equal(pack.output.docs.length, 2);
  assert.equal(pack.output.deadline, "2028-12-01");
  const draft = T.runTool("draft_enquiry", {question: "Which documents do I need?"}, apply(c, "name", "Luca"));
  assert.match(draft.case.draft, /Luca/);
  assert.match(draft.case.draft, /Which documents/);
  assert.equal(draft.output.draft, draft.case.draft);
});

test("outputs stay small", () => {
  let c = apply(ehicCase(), "departure", "2029-02-28");
  for (const [f, v] of [["name", "Luca"], ["needs", "Health, Liability, Household, Travel"], ["trip", "31"], ["workNote", "x".repeat(600)], ["activities", "y".repeat(600)], ["existing", "z".repeat(600)], ["draft", "d".repeat(600)]]) c = apply(c, f, v);
  const args = {update_case: {field: "home", value: "Zurich"}, life_event: {id: "job"}, trip_check: {days: 31}, simulate_costs: {cost: 6000, days: 3, under25: false}, draft_enquiry: {question: "q".repeat(600)}};
  for (const tool of T.TOOLS) {
    const r = T.runTool(tool.name, args[tool.name] || {}, c);
    assert.ok(!r.output.error, tool.name + ": " + r.output.error);
    assert.ok(JSON.stringify(r.output).length < 4000, tool.name);
  }
});

test("unknown tool", () => {
  const c = T.blankCase();
  const r = T.runTool("buy_policy", {}, c);
  assert.ok(r.output.error);
  assert.deepEqual(r.case, c);
});

test("tool definitions are strict JSON schemas", () => {
  for (const t of T.TOOLS) {
    assert.equal(typeof t.description, "string");
    assert.equal(t.parameters.type, "object");
    assert.equal(t.parameters.additionalProperties, false);
  }
});
