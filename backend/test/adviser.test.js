const test = require("node:test");
const assert = require("node:assert/strict");
const { startCall, followUp } = require("../src/adviser");
const R = require("../../frontend/public/shared/rules.js");
const T = require("../../frontend/public/shared/adviser-tools.js");

const ehic = {...T.blankCase(), name: "Luca", policy: R.POLICY.ehic, work: "No Swiss employment", workNote: "Italy only", arrival: "2028-09-01"};
const { history: _ignored, ...caseNoHistory } = ehic;
const context = JSON.stringify({case: caseNoHistory, history: [["Luca", "Only in Milan"]]});

const text = t => Response.json({output: [{type: "message", role: "assistant", content: [{type: "output_text", text: t}]}]});
const call = (name, args, id) => ({type: "function_call", id: "fc_" + id, call_id: "call_" + id, name, arguments: JSON.stringify(args)});
const calls = (...items) => Response.json({output: items});

function queueFetch(t, responses) {
  const requests = [];
  const mock = t.mock.method(global, "fetch", async (url, options) => {
    requests.push({url, options});
    if (url.endsWith("calls")) return new Response("v=0 demo answer");
    const next = responses.length > 1 ? responses.shift() : responses[0];
    return typeof next === "function" ? next() : next;
  });
  return {requests, mock};
}

test("voice and follow-up share case facts while the key stays on the server", async t => {
  const { requests } = queueFetch(t, [() => text("What date does the internship start?")]);
  assert.equal(await startCall({sdp: "v=0 demo", context}), "v=0 demo answer");
  const config = JSON.parse(requests[0].options.body.get("session"));
  assert.match(config.instructions, /Only in Milan/);
  assert.match(config.instructions, /Italy only/);
  assert.equal(config.audio.input.turn_detection.interrupt_response, true);
  const turn = await followUp({context, message: "I started a Zurich internship"});
  assert.equal(turn.reply, "What date does the internship start?");
  assert.deepEqual(turn.updates, []);
  const chat = JSON.parse(requests[1].options.body);
  assert.equal(chat.store, false);
  assert.equal(chat.text, undefined);
  assert.match(chat.input[0].content, /Italy only/);
  assert.match(chat.input[1].content, /internship/);
  assert.ok(!JSON.stringify(chat).includes(process.env.OPENAI_API_KEY || "sk-never"));
});

test("call session gets the rule tools", async t => {
  const { requests } = queueFetch(t, [text("unused")]);
  await startCall({sdp: "v=0 demo", context});
  const config = JSON.parse(requests[0].options.body.get("session"));
  const names = config.tools.map(tool => tool.name);
  assert.ok(names.includes("health_route"));
  assert.ok(names.includes("update_case"));
  assert.ok(config.tools.every(tool => tool.type === "function" && tool.parameters.type === "object"));
  assert.doesNotMatch(config.instructions, /CHF 41/);
  assert.match(config.instructions, /Mila/);
});

test("chat runs tools and returns sources", async t => {
  const { requests } = queueFetch(t, [
    calls(call("update_case", {field: "work", value: "Working in Switzerland"}, 1), call("health_route", {}, 2)),
    text("You will probably need Swiss health insurance."),
  ]);
  const turn = await followUp({context, message: "I've just started an internship in Zurich"});
  assert.equal(turn.reply, "You will probably need Swiss health insurance.");
  assert.deepEqual(turn.updates, [{field: "work", value: "Working in Switzerland"}]);
  assert.ok(turn.sources.includes(R.SOURCES.health));
  assert.equal(turn.case.work, "Working in Switzerland");
  assert.equal(turn.case.history, undefined);
  const second = JSON.parse(requests[1].options.body);
  assert.equal(second.tools.find(tool => tool.name === "health_route").type, "function");
  const outputs = second.input.filter(item => item.type === "function_call_output");
  assert.equal(outputs.length, 2);
  assert.match(outputs.find(o => o.call_id === "call_2").output, /"swiss"/);
  assert.ok(second.input.some(item => item.type === "function_call" && item.call_id === "call_1"));
});

test("chat reports invalid tool arguments to the model and keeps the case", async t => {
  const { requests } = queueFetch(t, [
    calls(call("update_case", {field: "policy", value: "EHIC"}, 1)),
    text("Could you tell me which insurance you have?"),
  ]);
  const turn = await followUp({context, message: "EHIC"});
  assert.deepEqual(turn.updates, []);
  assert.equal(turn.case.policy, R.POLICY.ehic);
  const out = JSON.parse(requests[1].options.body).input.find(item => item.type === "function_call_output");
  assert.match(out.output, /one of/);
});

test("caps tool rounds", async t => {
  let n = 0;
  const { mock } = queueFetch(t, [() => calls(call("health_route", {}, ++n))]);
  const turn = await followUp({context, message: "Loop forever"});
  assert.equal(turn.reply, "Sorry, I lost track. Could you ask that again?");
  assert.equal(mock.mock.callCount(), 5);
});

test("invalid SDP, context and empty questions are rejected before creating paid sessions", async () => {
  await assert.rejects(startCall({context, sdp: "invalid"}), {status: 400});
  await assert.rejects(followUp({context, message: "  "}), {status: 400});
  await assert.rejects(followUp({context: "not json", message: "Hi"}), {status: 400});
  await assert.rejects(followUp({context: "x".repeat(9001), message: "Hi"}), {status: 400});
});

test("provider quota error is recoverable and keeps the case local", async t => {
  t.mock.method(global, "fetch", async () => new Response("private provider details", {status: 429}));
  await assert.rejects(followUp({context, message: "What about sports?"}), {status: 429, message: /quota/});
});

test("chat returns cards", async t => {
  queueFetch(t, [
    calls(call("health_route", {}, 1), call("update_case", {field: "level", value: "Exchange"}, 2)),
    text("You can apply for an exemption."),
  ]);
  const turn = await followUp({context, message: "What applies to me?"});
  assert.deepEqual(turn.cards.map(c => c.tool), ["health_route"]);
  assert.equal(turn.cards[0].source, R.SOURCES.health);
  assert.equal(turn.cards[0].output.id, "ehic");
});

test("chat carries ticks", async t => {
  queueFetch(t, [calls(call("mark_done", {item: "applied", done: true}, 1)), text("Noted that you applied.")]);
  const turn = await followUp({context, message: "I applied yesterday"});
  assert.deepEqual(turn.updates, [{field: "done", value: {item: "applied", done: true}}]);
  assert.equal(turn.case.done.applied, true);
  assert.deepEqual(turn.cards, []);
});

test("prompt covers memory", async t => {
  const { requests } = queueFetch(t, [text("unused")]);
  await startCall({sdp: "v=0 demo", context});
  const config = JSON.parse(requests[0].options.body.get("session"));
  assert.match(config.instructions, /open_items/);
  assert.match(config.instructions, /mark_done/);
});
