const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require("node:path").join(__dirname, "../../frontend/public/app/call-orb.js"), "utf8");

function simulate() {
  const ids = Object.fromEntries(["voice-art", "voice-label", "voice-hint", "voice-stage"].map(id => [id, { dataset: {}, style: { setProperty() {} } }]));
  const env = { window: {}, document: { getElementById: id => ids[id] }, matchMedia: () => ({ matches: false }) };
  let frame;
  env.requestAnimationFrame = fn => (frame = fn, 1);
  env.cancelAnimationFrame = () => {};
  vm.runInNewContext(source, env);
  return { orb: env.window.studentCoverOrb, state: () => ids["voice-stage"].dataset.state, step: t => frame(t) };
}
test("a pause in remote audio or response.done does not give the turn away", () => {
  const { orb, state, step } = simulate();
  orb.connect(); orb.live(); orb.think(true);
  orb.playback("started", "response-1");
  step(1);
  assert.equal(state(), "speaking");
  orb.think(false);
  step(2100);
  assert.equal(state(), "speaking");
  orb.playback("stopped", "response-1");
  step(2500);
  assert.equal(state(), "listening");
});
test("new playback ignores stale completion and a real interruption can take priority", () => {
  const { orb, state, step } = simulate();
  orb.connect(); orb.live();
  orb.playback("started", "old"); orb.playback("started", "new");
  orb.playback("stopped", "old"); step(10);
  assert.equal(state(), "speaking");
  orb.speech(true); orb.playback("cleared", "new"); step(20);
  assert.equal(state(), "interrupted");
  step(920); assert.equal(state(), "hearing");
  orb.speech(false); step(30);
  assert.equal(state(), "thinking");
  orb.end();
  assert.equal(state(), "ready");
});
test("practice playback stays distinct from live microphone input", () => {
  const { orb, state } = simulate();
  orb.rehearsal(true); assert.equal(state(), "rehearsal");
  orb.rehearsal(false); assert.equal(state(), "ready");
});


test("muted does not react to input detection during a pause or paint an input state", () => {
  const { orb, state, step } = simulate();
  orb.connect(); orb.live(); orb.playback("started", "active");
  orb.mute(true); orb.speech(true); step(1000);
  assert.equal(state(), "speaking");
  orb.playback("stopped", "active"); orb.speech(false); step(1100);
  assert.equal(state(), "muted");
  orb.end(); orb.fallback(); assert.equal(state(), "error");
  orb.fallback("text"); assert.equal(state(), "text");
});
