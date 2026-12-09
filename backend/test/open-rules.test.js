// Rules behind the open case app (frontend/public/app/open-rules.js).
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
global.window = global.window || {};
require(path.join(__dirname, "../../frontend/public/app/open-rules.js"));
const R = window.SCOpen;
const base = { name: "Test Student", purpose: "exchange", arrival: "2026-09-14", end: "2027-02-13", housing: "shared", place: "city", permit: "applied", travel: "", liability: "own", work: "none" };
const with_ = (o) => { const f = { ...base, ...o }; f.region = R.regionOf(f.country); return f; };

test("EU student with statutory cover and no job gets the EHIC exemption, due three months after arrival", () => {
  const r = R.route(with_({ country: "italy", cover: "statutory" }));
  assert.strictEqual(r.id, "ehic");
  assert.strictEqual(r.authority, "SVA Zürich");
  assert.strictEqual(r.deadline, "2026-12-14");
});

test("a job switches neighbouring-country students to the option right, others to Swiss insurance", () => {
  assert.strictEqual(R.route(with_({ country: "germany", cover: "statutory", work: "yes" })).id, "neighbour");
  assert.strictEqual(R.route(with_({ country: "spain", cover: "statutory", work: "yes" })).id, "swiss");
  assert.strictEqual(R.route(with_({ country: "india", cover: "private", work: "yes" })).id, "swiss");
});

test("private and non-EU cover needs the equivalence check; no cover means Swiss basic insurance", () => {
  assert.strictEqual(R.route(with_({ country: "united states", cover: "private" })).id, "private");
  assert.strictEqual(R.route(with_({ country: "france", cover: "private" })).id, "private");
  assert.strictEqual(R.route(with_({ country: "brazil", cover: "none" })).id, "swiss");
});

test("short stays without work and unclear insurance are handled before anything is filed", () => {
  assert.strictEqual(R.route(with_({ country: "italy", cover: "statutory", end: "2026-11-01" })).id, "short");
  assert.strictEqual(R.route(with_({ country: "italy", cover: "unsure" })).id, "unsure");
});

test("another canton is not sent to SVA Zürich", () => {
  assert.notStrictEqual(R.route(with_({ country: "italy", cover: "statutory", place: "other" })).authority, "SVA Zürich");
});

test("a job reported later starts a new deadline from the job", () => {
  const f = with_({ country: "germany", cover: "statutory", work: "yes", jobStart: "2027-01-10" });
  assert.strictEqual(R.route(f).deadline, "2027-04-10");
});

test("guided answers are read into structured facts", () => {
  const f = {};
  for (const [id, a] of [["name", "I'm Maria Rossi"], ["country", "I'm from Milan"], ["cover", "Statutory (public), with EHIC"], ["work", "Maybe later"], ["housing", "Shared flat with 2 flatmates"], ["liability", "Through my parents abroad"], ["travel", "Ski weekend in Davos"]])
    R.questions.find(q => q.id === id).apply(f, a);
  assert.strictEqual(f.name, "Maria Rossi");
  assert.strictEqual(f.country, "italy");
  assert.strictEqual(f.region, "eu");
  assert.strictEqual(f.cover, "statutory");
  assert.strictEqual(f.work, "planned");
  assert.strictEqual(f.flatmates, 2);
  assert.strictEqual(f.liability, "parents");
  assert.ok(f.winter);
});

test("AI updates are validated and normalised", () => {
  const f = {};
  assert.deepStrictEqual(R.applyField(f, "country", "Germany"), ["you"]);
  assert.strictEqual(f.region, "eu");
  R.applyField(f, "cover", "public insurance with EHIC");
  assert.strictEqual(f.cover, "statutory");
  assert.strictEqual(R.applyField(f, "arrival", "not a date"), null);
  assert.strictEqual(R.applyField(f, "unknown", "x"), null);
  R.applyField(f, "arrival", "2026-09-01");
  assert.strictEqual(f.arrival, "2026-09-01");
});

test("the example student builds a complete plan with a liability comparison and rescue warning", () => {
  const f = R.exampleFacts("2026-12-08");
  assert.ok(R.complete(f));
  const ids = R.plan(f, "2026-12-08").items.map(i => i.id);
  for (const id of ["health", "liability", "rescue", "deadline"]) assert.ok(ids.includes(id), id);
});

test("a passed deadline is shown as overdue", () => {
  const f = with_({ country: "italy", cover: "statutory", arrival: "2026-01-01", end: "2026-12-31" });
  assert.match(R.plan(f, "2026-12-08").items[0].due, /Overdue/);
});

test("the prepared exemption form asks the student only for what the consultation could not know", () => {
  const f = with_({ country: "italy", cover: "statutory" });
  const form = R.exemptionForm(f, {});
  const needs = form.steps.flatMap(s => s.rows || []).filter(r => r[2].startsWith("need:")).map(r => r[2]);
  assert.deepStrictEqual(needs.sort(), ["need:address", "need:dob", "need:email", "need:homeAddress"]);
  assert.ok(R.docsNeeded(f).some(d => d.id === "ehic" && d.required));
});

test("a doctorate counts like paid work: option right for neighbours, Swiss insurance for others", () => {
  assert.strictEqual(R.route(with_({ country: "france", cover: "statutory", purpose: "phd" })).id, "neighbour");
  assert.strictEqual(R.route(with_({ country: "spain", cover: "statutory", purpose: "phd" })).id, "swiss");
});

test("co-insured through parents counts like own statutory cover", () => {
  assert.strictEqual(R.questions.find(q => q.id === "cover").apply.length, 2);
  const f = with_({ country: "spain" });
  R.questions.find(q => q.id === "cover").apply(f, "Through my parents' public insurance");
  assert.strictEqual(f.cover, "family");
  assert.strictEqual(R.route(f).id, "ehic");
});

test("people who are not here to study are sent to SVA, not given a student route", () => {
  const r = R.route(with_({ country: "germany", cover: "statutory", purpose: "other" }));
  assert.strictEqual(r.id, "other-category");
  assert.strictEqual(r.kind, "check");
  assert.ok(!R.complete(with_({ country: "germany", cover: "statutory", purpose: undefined })));
});

test("exemptions carry the 3 + 3 year limit; Swiss insurance shows choices and 30 November", () => {
  const long = R.plan(with_({ country: "italy", cover: "statutory", end: "2030-09-01" }), "2026-12-08").items.find(i => i.id === "renew");
  assert.match(long.body, /14 Sep 2029/);
  const ids = R.plan(with_({ country: "spain", cover: "statutory", work: "yes", hours: 10 }), "2026-12-08").items.map(i => i.id);
  for (const id of ["choices", "cancel", "accident"]) assert.ok(ids.includes(id), id);
});

test("the AI prompt states the full student-route rules", () => {
  const t = R.instructions({}, "2026-12-08");
  for (const w of ["doctorate", "3 + 3", "30 November", "option right", "co-insured", "purpose=other"]) assert.ok(t.includes(w), w);
});

test("routes the report names: GHIC, Swiss student package, referred work, flatmate policy", () => {
  assert.strictEqual(R.route(with_({ country: "uk", cover: "statutory" })).id, "ehic");
  const pkg = with_({ country: "united states", cover: "package" });
  assert.strictEqual(R.route(pkg).id, "package");
  assert.ok(R.docsNeeded(pkg).some(d => d.id === "pkgpolicy"));
  assert.strictEqual(R.route(with_({ country: "germany", cover: "statutory", work: "yes", workWhere: "complex" })).kind, "check");
  const de = R.plan(with_({ country: "germany", cover: "statutory", work: "yes", workWhere: "ch", hours: 8 }), "2026-12-08").items;
  assert.match(de.find(i => i.id === "homeins").body, /EUR 565/);
  assert.match(R.plan(with_({ country: "italy", cover: "statutory", liability: "flatmate" }), "2026-12-08").items.find(i => i.id === "liability").title, /named/);
});

test("the guided name question rejects greetings and keeps real names", () => {
  const q = R.questions.find(x => x.id === "name");
  assert.ok(q.validate("hello")); assert.ok(q.validate("test"));
  assert.strictEqual(q.validate("Hi, I'm Lena Vogt"), "");
  const f = {}; q.apply(f, "Hi, I'm Lena Vogt"); assert.strictEqual(f.name, "Lena Vogt");
});

test("students who need Swiss cover are offered a recognised student package next to basic insurance", () => {
  const working = with_({ country: "spain", cover: "statutory", work: "yes", workWhere: "ch", hours: 10 });
  const r = R.route(working);
  assert.strictEqual(r.id, "swiss");
  assert.strictEqual(r.pkg, true);
  assert.match(r.detail, /student package/);
  const offers = R.basicOffers(working).offers;
  assert.strictEqual(offers.filter(o => o.pkg).length, 2);
  assert.ok(offers.some(o => !o.pkg), "basic insurers stay in the comparison");
  assert.match(R.plan(working, "2026-10-01").items[0].cta, /packages and basic/);
  assert.strictEqual(R.route(with_({ country: "brazil", cover: "none" })).pkg, true);
  assert.strictEqual(R.route(with_({ country: "india", cover: "private", work: "yes" })).pkg, true);
});

test("employed doctoral candidates keep basic insurance without packages", () => {
  const phd = with_({ country: "spain", cover: "statutory", purpose: "phd" });
  assert.ok(!R.route(phd).pkg);
  assert.strictEqual(R.basicOffers(phd).offers.filter(o => o.pkg).length, 0);
});

test("a working student who bought a package applies for the package exemption", () => {
  const r = R.route(with_({ country: "spain", cover: "package", work: "yes", workWhere: "ch", hours: 10 }));
  assert.strictEqual(r.id, "package");
  assert.ok(R.docsNeeded(with_({ country: "spain", cover: "package", work: "yes" })).some(d => d.id === "pkgpolicy" && d.required));
});

test("the example student matches the thesis: Sofia from Valencia on a two-year master's", () => {
  const f = R.exampleFacts("2026-12-08");
  assert.strictEqual(f.purpose, "degree");
  assert.match(f.homeAddress, /València/);
  assert.ok(f.end >= "2028-11-01", f.end);
  assert.strictEqual(R.route(f).pkg, true);
});
