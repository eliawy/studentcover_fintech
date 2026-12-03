const test = require("node:test");
const assert = require("node:assert/strict");
const { startCall, followUp } = require("../src/adviser");
const context = JSON.stringify({plan:{work:"Italy only"},history:[["Maria","Only in Milan"]]});

test("voice and follow-up share case facts while the key stays on the server", async t => {
  const requests = [];
  t.mock.method(global, "fetch", async (url, options) => {
    requests.push({url,options});
    if (url.endsWith("calls")) return new Response("v=0 demo answer");
    const turn={reply:"What date does the internship start?",updates:[{field:"work",value:"Zurich internship"}]};
    return Response.json({output:[{type:"message",content:[{type:"output_text",text:JSON.stringify(turn)}]}]});
  });
  assert.equal(await startCall({sdp:"v=0 demo",context}),"v=0 demo answer");
  const config=JSON.parse(requests[0].options.body.get("session"));
  assert.match(config.instructions,/Only in Milan/);
  assert.equal(config.audio.input.turn_detection.interrupt_response,true);
  assert.equal(config.tools[0].name,"update_plan");
  const turn=await followUp({context,message:"I started a Zurich internship"});
  assert.equal(turn.updates[0].field,"work");
  const chat=JSON.parse(requests[1].options.body);
  assert.equal(chat.store,false);
  assert.match(chat.input[0].content,/Italy only/);
  assert.match(chat.input[1].content,/internship/);
});

test("invalid SDP and empty questions are rejected before creating paid sessions", async () => {
  await assert.rejects(startCall({context,sdp:"invalid"}),{status:400});
  await assert.rejects(followUp({context,message:"  "}),{status:400});
});

test("provider quota error is recoverable and keeps the case local", async t => {
  t.mock.method(global,"fetch", async()=>new Response("private provider details",{status:429}));
  await assert.rejects(followUp({context,message:"What about sports?"}),{status:429,message:/quota/});
});
