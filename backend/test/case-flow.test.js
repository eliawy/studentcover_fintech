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
