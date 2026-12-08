const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");

global.window = {};
global.Blob = class { constructor(parts, opts) { this.parts = parts; this.type = opts?.type; } };
require(path.join(__dirname, "../../frontend/public/app/case-story.js"));
require(path.join(__dirname, "../../frontend/public/app/case-pdf.js"));
const S = window.SCStory;

test("every consultation answer fills known case facts", () => {
  const keys = new Set(S.facts.map(f => f.key));
  const filled = new Set();
  for (const t of S.turns) for (const k of Object.keys(t.set)) { assert.ok(keys.has(k), k); filled.add(k); }
  assert.deepStrictEqual([...filled].sort(), [...keys].sort());
});

test("live answers come first, the rest can come from the profile", () => {
  const firstProfile = S.turns.findIndex(t => !t.live);
  assert.ok(firstProfile >= 3);
  assert.ok(S.turns.slice(firstProfile).every(t => !t.live));
});

test("an unclear insurance answer is flagged, then cleared by the follow-up question", () => {
  const unclear = S.turns.find(t => t.id === "q2"), clarified = S.turns.find(t => t.id === "q2b");
  assert.strictEqual(unclear.flag.cover, "To check");
  assert.strictEqual(clarified.flag.cover, "");
  assert.match(clarified.set.cover, /statutory/);
});

test("application PDF is a one-page PDF with the signature and enclosures", () => {
  const blob = window.SCPdf.app({ form: S.form, docs: ["EHIC", "Enrolment confirmation"], strokes: [[[10, 10], [40, 30], [80, 12]]], date: "28 Sep 2026", reference: "SC-TEST" });
  const text = Buffer.from(blob.parts[0]).toString("latin1");
  assert.strictEqual(blob.type, "application/pdf");
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.match(text, /Application for exemption from/);
  assert.match(text, /Enrolment confirmation/);
  assert.match(text, / l\n/);
  assert.match(text, /%%EOF\n$/);
});

test("decision letter states validity and conditions in both languages", () => {
  assert.ok(S.decision.de.some(p => p.includes("13. Februar 2027")));
  assert.ok(S.decision.en.some(p => p.includes("13 Feb 2027")));
  assert.ok(S.decision.en.some(p => /work in Switzerland/.test(p)));
});

test("SVA application follows the real wizard and covers its mandatory fields", () => {
  const sva = S.sva;
  assert.match(sva.url, /^https:\/\/www\.eadminportal\.ch\/svazh\/ekvg\//);
  assert.deepStrictEqual(sva.steps.map(s => s.n), [1, 2, 3, 4]);
  const fields = sva.steps.flatMap(s => (s.rows || []).map(r => r[0]));
  for (const f of ["First name", "Surname", "Date of birth", "Nationality", "Residence permit", "Email", "Swiss address", "Children", "Employment", "Leave Switzerland afterwards?", "Home-country address", "Benefits received"])
    assert.ok(fields.includes(f), f);
  const uploads = sva.steps.find(s => s.n === 4).uploads.map(u => u.doc);
  assert.ok(uploads.includes("ehic") && uploads.includes("enrol"));
  assert.ok(sva.steps.flatMap(s => s.rows || []).every(r => ["call", "profile", "you"].includes(r[2])));
  assert.ok(sva.limitMb === 20);
});

test("pre-flight sheet PDF is a preparation aid, not a signed application", () => {
  const blob = window.SCPdf.sheet({ sva: S.sva, docs: ["EHIC, front and back", "Enrolment confirmation"], date: "28 Sep 2026" });
  const text = Buffer.from(blob.parts[0]).toString("latin1");
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.match(text, /Pre-flight sheet/);
  assert.match(text, /not an application/);
  assert.match(text, /Nationality/);
  assert.doesNotMatch(text, /signed/i);
  assert.match(text, /%%EOF\n$/);
});

test("sending to SVA shows what is shared and keeps unrelated facts back", () => {
  assert.ok(S.svaShare.sent.some(t => /EHIC/.test(t)) && S.svaShare.sent.some(t => /Enrolment/.test(t)));
  assert.ok(S.svaShare.kept.some(t => /flat/i.test(t)));
  assert.ok(!S.svaShare.sent.some(t => /flat|trip|liability/i.test(t)));
});

test("liability comparison puts offers that fit first, then by price", () => {
  const order = [...S.liability.offers].sort((a, b) => (b.fits - a.fits) || a.monthly - b.monthly);
  assert.strictEqual(order.length, 4);
  assert.ok(order.slice(0, 3).every(o => o.fits) && !order[3].fits);
  for (let i = 1; i < 3; i++) assert.ok(order[i].monthly >= order[i - 1].monthly);
  assert.ok(S.liability.offers.filter(o => o.fits).every(o => o.cover.some(([t, v]) => /Tenant damage/.test(t) && v === true)));
});

test("an insurer receives contact and flat details, never health or work data", () => {
  const sent = S.liability.sent.map(([k, v]) => k + " " + v).join(" ");
  assert.match(sent, /Nicolas Engel/);
  assert.match(sent, /Shared flat/);
  assert.doesNotMatch(sent, /EHIC|TK|Techniker|permit|job|work/i);
  assert.ok(S.liability.kept.some(t => /Health insurance/.test(t)));
});
