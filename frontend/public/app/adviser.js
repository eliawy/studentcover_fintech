const el = id => document.getElementById(id);
const key = "studentcover.adviser.v1";
const fromPlanner = new URLSearchParams(location.search).get("mode") === "request" && window.parent !== window;
let nextStage = false, discardAdviserState = false;
let plannerFields;

const welcome = "What will a normal week look like during your semester?";
const blank = () => ({ history: [["Adviser", welcome]], work: "", trip: 0, priority: "", draft: "" });
let state = blank();
try { const old = JSON.parse(localStorage.getItem(key)); if (!fromPlanner && Array.isArray(old?.history)) state = { ...state, ...old }; } catch {}
const demoKey = "studentcover.adviser.nicolas";
let personalState;
try {
  const sample = JSON.parse(sessionStorage.getItem(demoKey));
  if (!fromPlanner && sample?.nicolasDemo && Array.isArray(sample.history)) { personalState = state; state = sample; }
} catch {}
if (state.nicolasDemo) window.StudentCoverPartner?.selectCase(state.rehearsal ? "nicolas.rehearsal" : true);
if (!fromPlanner) nextStage = Boolean(state.nextStage);
function saveAdviserState() {
  if (fromPlanner || discardAdviserState) return;
  try { (state.nicolasDemo ? sessionStorage : localStorage).setItem(state.nicolasDemo ? demoKey : key, JSON.stringify(state)); } catch {}
}
let guided = Boolean(state.nicolasDemo), pending = false, chatVersion = 0, deadline;
let peer, stream, channel, speaking = false, attempt = 0, callWasConnected = false;
const captionValues = { you:"", adviser:"" };
let captionsShown = true;
function caption(role, text, append = false) {
  if (typeof text !== "string") return;
  const next = (append ? captionValues[role] + text : text).slice(-520);
  captionValues[role] = next;
  const row = el("caption-" + role);
  row.querySelector("span").textContent = next;
  row.hidden = !next;
  el("caption-wait").hidden = Boolean(captionValues.you || captionValues.adviser);
}
function setCaptions(active) {
  el("voice-captions").hidden = !active;
  if (!active) { caption("you",""); caption("adviser",""); }
}
el("toggle-captions").onclick = () => {
  captionsShown = !captionsShown;
  el("caption-lines").hidden = !captionsShown;
  el("toggle-captions").setAttribute("aria-pressed", String(captionsShown));
  el("toggle-captions").textContent = captionsShown ? "Hide" : "Show";
};
function say(role, message) {
  state.history.push([role, message]);
  state.history = state.history.slice(-80);
  if (speaking && !peer && role === "Adviser") readRehearsalReply(message);
  render();
}
function readRehearsalReply(message) {
  if (!window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(message);
  utterance.onstart = () => { if (guided && speaking && !peer) window.studentCoverOrb?.rehearsal(true); };
  utterance.onend = utterance.onerror = () => { if (!peer) { window.studentCoverOrb?.rehearsal(false); if(state.rehearsal) window.studentCoverOrb?.fallback("practice"); } };
  speechSynthesis.speak(utterance);
}
function rehearsal(input) {
  const t = input.toLowerCase();
  const supplied = input.match(/^i (?:already )?(?:have|hold)(?: an?| some)? (.+)$/i);
  if (supplied && /insurance|cover|policy|card|ehic/i.test(supplied[1])) {
    applyUpdate({field:"existing",value:supplied[1]});
    if (/^german statutory health insurance$/i.test(supplied[1])) {
      return "I’ve noted that you report German statutory health insurance. Will you also be working during the exchange, and if so, where? We can prepare an enquiry about which proof is needed. This does not confirm an exemption.";
    }
    return "I’ve noted the insurance you reported. That does not confirm which dates, places or activities it covers. Check the policy wording.";
  }
  if (/what existing insurance did i report|what insurance did i (say|tell)/.test(t)) {
    return state.existing ? "You reported: " + state.existing + ". Check the actual document before relying on that cover." : "You haven’t reported an existing policy in this case yet.";
  }

  if (/why|explain|what.*(plan|next)|summary/.test(t))
    return [state.work && "Work: " + state.work, state.trip && travel(), state.priority && "Your priority: " + state.priority].filter(Boolean).join(". ") || "Start with work or travel so we can identify a question worth checking.";
  if (/internship|working in zurich|work in switzerland/.test(t)) {
    state.work = "Swiss employment — request a new assessment"; state.draft = "";
    return "Your work situation has changed. I’ve reopened the health-cover question. From what date will you work in Zurich? Include that date when you prepare the enquiry.";
  }
  if (/\b\d{4}-\d{2}-\d{2}\b/.test(t) && state.work.startsWith("Swiss employment")) {
    state.work = "Swiss employment from " + t.match(/\b\d{4}-\d{2}-\d{2}\b/)[0] + " — confirmation needed"; state.draft = "";
    return "I’ve added that start date. You can now prepare an updated enquiry.";
  }
  if (/only in (milan|italy)/.test(t)) {
    state.work = "Paid work in Italy only — confirmation needed"; state.draft = "";
    return "I’ll flag your Italian job for confirmation. Your sample travel policy also has a trip-length limit. How long is your longest planned leisure trip?";
  }
  if (/milan|saturday|weekend job/.test(t)) {
    state.work = "Milan job — work location to confirm"; state.draft = "";
    return "Will you do any of that paid work from Zurich, or only while physically in Milan?";
  }
  if (/study only|no paid work/.test(t)) {
    state.work = "No paid work reported"; state.draft = "";
    if (/^german statutory health insurance$/i.test(state.existing || "")) {
      return "You’ve reported existing German statutory cover and no paid work. Let’s review what proof a cantonal office might ask for before you buy anything. Choose Review this discussion.";
    }
    return "Understood. How long is your longest planned leisure trip during the semester?";
  }
  const days = t.match(/\b(\d{1,3})[ -]?days?\b/);
  if (days && Number(days[1]) > 0) {
    applyUpdate({field:"trip",value:days[1]}); return travel() + " When comparing offers, what matters more to you: price or a smaller deductible?";
  }
  if (/trip|travel|ski/.test(t)) return (state.trip ? travel() : "The fictional policy limits eligible European leisure trips to 30 days.") + " Specific activities, eligible expenses and dates still need checking against the wording.";
  if (/deductible|lowest price/.test(t)) {
    applyUpdate({field:"priority",value:t.includes("deductible") ? "Lower deductible" : "Lowest price"});
    return "I’ve saved your preference. The planner will use “" + state.priority + "” when you return.";
  }
  if (/draft|paperwork/.test(t)) {
    state.draft = "Please confirm which documents are required to assess health cover for my Zurich exchange. My employment situation: " + (state.work || "to be confirmed") + ".";
    return "Your draft is on the shared screen. You can review it before contacting the relevant office.";
  }
  return "The rehearsal covers work location, trip length, preferences and a draft enquiry. Try a suggested reply or start the AI call for an open conversation.";
}
function travel() {
  return state.trip + " days " + (state.trip > 30 ? "exceeds the sample policy’s 30-day trip limit. Ask about additional travel cover." : "fits the sample policy’s 30-day duration limit. Dates, destination and other terms still matter.");
}
function context() {
  const {history} = state;
  const plan = Object.fromEntries(window.StudentCoverReview.fields.filter(field => field in state).map(field => [field, state[field]]));
  return JSON.stringify({ plan, history:history.slice(-8).map(([role, text]) => [role, text.slice(0,400)]) });
}
function applyUpdate({field, value}) {
  if (field === "trip") {
    if (!Number.isInteger(Number(value)) || Number(value) < 1 || Number(value) > 999) return false;
    if (state.trip !== Number(value)) state.draft = "";
    state.trip = Number(value);
  } else {
    if (!["work","priority","activities","existing","draft"].includes(field) || typeof value !== "string") return false;
    const next = value.slice(0,600);
    if (field !== "draft" && state[field] !== next) state.draft = "";
    state[field] = next;
  }
  return true;
}
async function send(t) {
  if (pending) return;
  if (state.rehearsal) {
    const beat = window.StudentCoverNicolas.advance(state,t);
    if (!beat) return;
    say("You",t);
    applyUpdate({field:beat.update[0], value:beat.update[1]});
    state.rehearsalStep = beat.step;
    say("Adviser",beat.reply);
    return;
  }
  if (channel?.readyState === "open") {
    channel.send(JSON.stringify({type:"conversation.item.create",item:{type:"message",role:"user",content:[{type:"input_text",text:t}]}}));
    channel.send(JSON.stringify({type:"response.create"})); say("You",t);
  } else if (guided) { say("You",t); say("Adviser",rehearsal(t)); }
  else {
    const version = ++chatVersion;
    const prior = context();
    pending = true; window.studentCoverOrb?.think(true); el("status").textContent = "Adviser is replying…"; say("You", t);
    try {
      const r = await fetch("/api/adviser/chat", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:t,context:prior}),signal:AbortSignal.timeout(30000)});
      const result = await r.json();
      if (!r.ok) throw Error(result.error || "Unable to reach the adviser.");
      if (version !== chatVersion) return;
      for (const update of result.updates.filter(u=>u.field !== "draft")) applyUpdate(update);
      for (const update of result.updates.filter(u=>u.field === "draft")) applyUpdate(update);
      say("Adviser",result.reply); el("status").textContent = "AI follow-up chat";
    } catch(e) {
      if (version === chatVersion) el("status").textContent = "Message unanswered. " + e.message;
    } finally {
      if (version === chatVersion) { pending = false; window.studentCoverOrb?.think(false); render(); }
    }
  }
}
function fillQuestion(question) {
  const field=el("message");
  field.value=question;field.focus();field.setSelectionRange(question.length,question.length);
}
let latestReview, reviewKey;
function renderReview() {
  const visible = Boolean(state.reviewAt) && !el("call").disabled;
  el("plan-title").textContent = visible ? "Coverage review" : "Your plan";
  el("coverage-review").hidden = !visible;
  el("plan").hidden = visible;
  el("finish-review").hidden = pending || callWasConnected || el("call").disabled || (state.rehearsal ? state.rehearsalStep < 3 : state.history.length < 2 && !visible);
  el("finish-review").textContent = visible ? "Continue to next steps" : "Review my answers";
  if (!visible) { latestReview = undefined; reviewKey = undefined; return; }
  const key = JSON.stringify(window.StudentCoverReview.fields.map(field=>state[field]));
  if (key === reviewKey) return;
  reviewKey = key;
  latestReview = window.StudentCoverReview.build(state);
  const primary=latestReview.primary;
  el("coverage-title").textContent=primary.label;
  el("review-next-note").textContent=primary.detail;
  const action=el("review-next-action");
  action.textContent=primary.action;
  action.onclick=()=>{if(primary.prompt) return fillQuestion(primary.prompt); el("paper").querySelector("details").open=true; el("letter").focus();};
  const content=el("review-content"); content.replaceChildren();
  for (const [heading, rows] of [["What you reported",latestReview.reported],["Still to check",latestReview.checks],["What to do next",latestReview.next]]) {
    const group=document.createElement("div"), h=document.createElement("h4"), list=document.createElement("ul");
    group.className="review-group";
    h.textContent=heading;group.append(h,list);
    if (!rows.length) { const empty=document.createElement("li");empty.textContent="Nothing recorded yet.";list.append(empty); }
    for (const row of rows) {
      const item=document.createElement("li"), name=document.createElement("strong");
      name.textContent=row.label;
      item.append(name,document.createTextNode(row.detail));
      if(row.source){
        const source=document.createElement("a");source.href=row.source;source.target="_blank";source.rel="noopener";
        source.textContent="Open sample policy";item.append(source);
      }
      list.append(item);
    }
    content.append(group);
  }
  const prompts=el("review-prompts");prompts.replaceChildren();
  for(const [label,question] of latestReview.prompts){
    const b=document.createElement("button");
    b.type="button";b.textContent=label;
    b.onclick=()=>fillQuestion(question);
    prompts.append(b);
  }
}
function finishReview() {
  if (peer || pending || callWasConnected || el("call").disabled) return;
  state.reviewAt = Date.now();
  nextStage = true;
  state.nextStage = true;
  render();
  el("next-step-heading").focus();
  window.scrollTo(0, 0);
}
el("next-step-back").onclick = () => {
  if (fromPlanner) { returnToPlanner(); return; }
  nextStage = false;
  state.nextStage = false;
  render();
  el("finish-review").focus();
  window.scrollTo(0, 0);
};
if (fromPlanner) {
  nextStage = true;
  window.addEventListener("message", event => {
    if (event.origin !== location.origin || event.source !== parent || event.data?.type !== "studentcover-request-profile" || plannerFields) return;
    plannerFields = window.StudentCoverPacket.validatePlannerFields(event.data.fields);
    window.StudentCoverPartner?.selectCase("planner."+Object.values(plannerFields).join("."));
    render();
    el("next-step-heading").focus();
  });
}
el("finish-review").onclick=finishReview;
function switchToNicolas(rehearse) {
  if (state.nicolasDemo || peer || el("call").disabled) return;
  chatVersion++; pending=false; speaking=false;
  window.speechSynthesis?.cancel();
  stopCall("Nicolas’s demo · fictional case");
  personalState=state;
  state=rehearse ? window.StudentCoverNicolas.start() : window.StudentCoverNicolas.build();
  guided=true; el("sound").hidden=!rehearse;
  if (rehearse) el("sound").textContent="Read replies aloud";
  window.StudentCoverPartner?.selectCase(rehearse ? "nicolas.rehearsal" : true);
  if (rehearse) { el("status").textContent = "Scripted Nicolas rehearsal · microphone off"; window.studentCoverOrb?.fallback("practice"); render(); }
  else finishReview();
}
el("load-nicolas-demo").onclick=()=>switchToNicolas(false);
el("rehearse-nicolas").onclick=()=>switchToNicolas(true);
function leaveNicolas() {
  if (!state.nicolasDemo) return;
  chatVersion++; pending=false; speaking=false; guided=false;
  window.speechSynthesis?.cancel();
  state=personalState || blank(); personalState=undefined; nextStage=false;
  try { sessionStorage.removeItem(demoKey); } catch {}
  window.StudentCoverPartner?.selectCase(false);
  stopCall("Back to your conversation");
}
el("leave-nicolas-demo").onclick=leaveNicolas;
el("export-review").onclick=()=>{
  if(!latestReview)return;
  const url=URL.createObjectURL(new Blob([window.StudentCoverReview.exportText(latestReview)],{type:"text/plain;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="studentcover-coverage-review.txt";a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
let previousCaseValues;
function renderCasePlan() {
  const needed = [];
  if (!state.existing) needed.push("Existing cover");
  else if (/EHIC|German statutory/i.test(state.existing)) needed.push("EHIC and coverage dates");
  if (!state.work) needed.push("Work plans");
  else if (/possible|confirm|internship|Swiss employment/i.test(state.work)) needed.unshift("Where and when you would work, and whether any work continues abroad");
  const rows = [
    ["Existing cover",state.existing || "Not discussed"],
    ["Paid work",state.work || "Not discussed"],
    ["Still to check",needed.join(" · ") || "Policy terms and any changes to your plans"],
    ...(state.trip ? [["Travel",travel()]] : []),
    ...(state.priority ? [["Preference",state.priority]] : [])
  ];
  if (previousCaseValues && JSON.stringify(previousCaseValues) === JSON.stringify(rows)) return;
  const prior = Object.fromEntries(previousCaseValues || []);
  const plan=el("plan"); plan.replaceChildren();
  const dl=document.createElement("dl"); plan.append(dl);
  for (const [label,value] of rows) {
    const group=document.createElement("div"), dt=document.createElement("dt"), dd=document.createElement("dd");
    group.className="case-plan-row";
    if (label === "Still to check") group.classList.add("case-needed");
    if (Object.hasOwn(prior,label) && prior[label] !== value) group.dataset.updated = "true";
    dt.textContent=label; dd.textContent=value; group.append(dt,dd); dl.append(group);
  }
  previousCaseValues = rows;
}
function render() {
  saveAdviserState();
  const sample = Boolean(state.nicolasDemo);
  el("adviser-main").classList.toggle("next-stage", nextStage);
  el("adviser-conversation").hidden = nextStage;
  el("adviser-plan").hidden = nextStage;
  el("next-step-stage").hidden = !nextStage;
  el("next-step-origin").textContent = fromPlanner ? "AFTER YOUR COVERAGE COMPARISON" : sample ? "NICOLAS’S DEMO CASE" : "AFTER YOUR CONSULTATION";
  el("next-step-back").textContent = fromPlanner ? "← Back to comparison" : "← Back to discussion";
  el("next-step-intro").textContent = fromPlanner ? "Keep your comparison and review the details you want to include in your next request." : "Use the details you just reviewed to prepare a request and track the reply.";
  if (nextStage && (!fromPlanner || plannerFields) && el("partner-handoff").hidden) window.StudentCoverPartner?.show(state, plannerFields);

  el("load-nicolas-demo").hidden = sample;
  el("rehearse-nicolas").hidden = sample;
  el("leave-nicolas-demo").hidden = !sample;
  el("call").hidden = sample || el("call").disabled;
  document.querySelector(".adviser-demo-shortcut").hidden = el("call").disabled;
  el("demo").hidden = sample || callWasConnected;
  el("practice-help").hidden = sample || el("call").disabled;
  el("voice-stage").hidden = sample && !state.rehearsal;
  el("use-text").hidden = Boolean(state.rehearsal) || !(callWasConnected || el("voice-stage").dataset.state === "error");
  el("planner-handoff").hidden = sample || el("call").disabled || window.parent === window;
  el("nicolas-demo-note").textContent = sample ? "Fictional case. No live AI, insurer or authority is contacted." : "Rehearse a scripted call, or go straight to sample answers. Your conversation stays separate.";
  const log = el("log"); log.replaceChildren();
  for (const [role,line] of state.history) {
    const p=document.createElement("p"), b=document.createElement("b");
    b.textContent=role==="Maria" ? "You" : role; p.append(b,document.createTextNode(line)); log.append(p);
  }
  log.scrollTop=log.scrollHeight;
  renderCasePlan();
  const choices=el("choices"); choices.replaceChildren();
  el("paper").hidden = !state.draft;
  if (document.activeElement !== el("letter")) el("letter").value = state.draft || "";
  el("comparison").hidden = sample || !state.priority;
  const offers = [["Separate",41,300],["Campus Essentials",53,200],["Campus Plus",71,100]];
  if (state.priority === "Lower deductible") offers.reverse();
  el("offers").replaceChildren(...offers.map(([name,cost,deductible]) => {
    const p=document.createElement("p"); p.textContent=name+" · CHF "+cost+" for the stay · CHF "+deductible+" deductible"; return p;
  }));
  el("follow-up-form").hidden = Boolean(state.rehearsal);
  document.querySelector(".room form button").disabled = pending || (el("call").disabled && channel?.readyState !== "open");
  el("call").setAttribute("aria-disabled",String(pending || el("call").disabled));
  el("demo").disabled = pending || el("call").disabled;
  renderReview();

  el("case-plan-foot").hidden = !el("coverage-review").hidden;
  if (state.rehearsal) {
    const line=window.StudentCoverNicolas.nextChoice(state);
    if (line) { const b=document.createElement("button"); b.type="button"; b.textContent=line; b.onclick=()=>send(line); choices.append(b); }
    return;
  }
  if (peer || !guided || sample) return;
  let options;
  if (!state.work) options=["I have German statutory health insurance","I study only","I work Saturdays in Milan"];
  else if (state.work.includes("location to confirm")) options=["Only in Milan","I work in Switzerland too"];
  else if (state.work.startsWith("Swiss employment —")) options=["I start on 2029-01-15","Draft my enquiry"];
  else if (!state.trip) options=["7 days","31 days"];
  else if (!state.priority) options=["Lowest price","Lower deductible"];
  else options=["Explain my plan","I started an internship in Zurich","Draft my enquiry"];
  for(const label of options){const b=document.createElement("button");b.textContent=label;b.onclick=()=>send(label);choices.append(b);}
}
function stopCall(message, failed=false) {
  callWasConnected = false;
  window.studentCoverOrb?.end();
  if (failed) window.studentCoverOrb?.fallback();
  setCaptions(false);
  clearTimeout(deadline); el("mute").hidden=true; attempt++; if(peer){peer.onconnectionstatechange=null;peer.close()} peer=null;channel=null;
  stream?.getTracks().forEach(track=>track.stop());stream=null;
  document.querySelector("audio").srcObject=null;el("call").disabled=false;el("end").hidden=true;el("status").textContent=message;render();
}
function finishSession(message) {
  const finished = callWasConnected;
  stopCall(finished ? message : "Call cancelled", /disconnect/i.test(message));
  if(finished){ state.reviewAt=Date.now(); render(); el("finish-review").focus(); }
}
el("call").onclick=async()=>{
  if(pending || state.nicolasDemo)return;
  guided=false;speaking=false;el("sound").hidden=true;el("demo").textContent="Practice with sample replies";
  const current=++attempt;
  window.studentCoverOrb?.connect();
  deadline=setTimeout(()=>{if(current===attempt)stopCall("Connection timed out. Try again or use chat.",true);},35000);
  el("call").disabled=true;el("end").hidden=false;el("status").textContent="Connecting…";
  render();
  try {
    if(!/^https?:$/.test(location.protocol)) throw Error("Live voice requires the local demo server.");
    const available=await fetch("/api/adviser").then(r=>r.json()).catch(()=>({enabled:false}));
    if(current!==attempt)return;
    if(!available.enabled)throw Error("Live voice needs the local server with an API key. On the hosted site, use “Your own case” with your own key. The guided rehearsal is ready.");
    const mic=await navigator.mediaDevices.getUserMedia({audio:true});
    if(current!==attempt){mic.getTracks().forEach(t=>t.stop());return}
    stream=mic; window.studentCoverOrb?.input(mic); const pc=peer=new RTCPeerConnection();render();window.speechSynthesis?.cancel();
    pc.ontrack=e=>{if(current!==attempt)return;const remote=e.streams[0] || new MediaStream([e.track]);
      document.querySelector("audio").srcObject=remote; window.studentCoverOrb?.output(remote);};
    pc.onconnectionstatechange=()=>{if(["disconnected","failed"].includes(pc.connectionState))callWasConnected ? finishSession("Call disconnected · review what was captured or continue by chat.") : stopCall("Could not connect. Try again or use chat.",true)};
    mic.getTracks().forEach(t=>pc.addTrack(t,mic));
    const dc=channel=pc.createDataChannel("adviser");
    let awaitingToolResponse = false;
    dc.onclose=()=>{if(current===attempt)finishSession("Call ended · review what was captured or continue by chat.");};
    dc.onopen=()=>{if(current!==attempt)return;clearTimeout(deadline);callWasConnected=true;window.studentCoverOrb?.live();setCaptions(true);el("mute").hidden=false;el("mute").textContent="Mute microphone";render();el("status").textContent="AI call connected · microphone on";dc.send(JSON.stringify({type:"response.create"}))};
    dc.onmessage=e=>{
      if(current!==attempt)return;
      let m;
      try { m=JSON.parse(e.data); } catch { return; }
      if(m.type==="input_audio_buffer.speech_started") { caption("you",""); window.studentCoverOrb?.speech(true); }
      if(m.type==="input_audio_buffer.speech_stopped") window.studentCoverOrb?.speech(false);
      if(m.type==="response.created") { caption("adviser",""); window.studentCoverOrb?.think(true); }
      if (["output_audio_buffer.started","output_audio_buffer.stopped","output_audio_buffer.cleared"].includes(m.type)) {
        window.studentCoverOrb?.playback(m.type.split(".")[1],m.response_id);
      }
      if(m.type==="error") window.studentCoverOrb?.think(false);
      if(m.type==="response.done"){
        if(awaitingToolResponse){awaitingToolResponse=false; dc.send(JSON.stringify({type:"response.create"}));}
        else window.studentCoverOrb?.think(false);
      }
      if(m.type==="error") el("status").textContent=m.error?.message || "Call event failed.";
      if(m.type==="conversation.item.input_audio_transcription.delta") caption("you",m.delta,true);
      if(m.type==="response.output_audio_transcript.delta") caption("adviser",m.delta,true);
      if(m.type==="conversation.item.input_audio_transcription.completed" && m.transcript) { caption("you",m.transcript); say("You",m.transcript); }
      if(m.type==="response.output_audio_transcript.done" && m.transcript) { caption("adviser",m.transcript); say("Adviser",m.transcript); }
      if(m.type==="response.function_call_arguments.done" && m.name==="update_plan"){
        let note;
        try{const {field,value}=JSON.parse(m.arguments);
          if(!applyUpdate({field,value}))throw Error();
          render();note="Updated the on-screen plan.";
        }catch{note="Could not update the field."}
        dc.send(JSON.stringify({type:"conversation.item.create",item:{type:"function_call_output",call_id:m.call_id,output:note}}));awaitingToolResponse=true;
      }
    };
    await pc.setLocalDescription(await pc.createOffer());
    const r=await fetch("/api/adviser",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sdp:pc.localDescription.sdp,context:context()})});
    if(!r.ok)throw Error((await r.json()).error || "Voice service unavailable.");
    if(current===attempt)await pc.setRemoteDescription({type:"answer",sdp:await r.text()});
  }catch(e){if(current===attempt)stopCall(e.name === "NotAllowedError" ? "Microphone access wasn’t granted. Use chat or try the scripted rehearsal." : e.message,true)}

};
el("use-text").onclick=()=>{
  if (peer || el("call").disabled) stopCall("Call ended. Your answers are kept.");
  window.studentCoverOrb?.fallback("text");
  el("status").textContent="Text mode · microphone off";
  el("message").focus();
};
el("end").onclick=()=>finishSession("Call ended · review your plan or continue by chat.");
el("sound").onclick=()=>{speaking=!speaking;el("sound").textContent=speaking?"Mute rehearsal":"Read replies aloud";if(speaking && !peer)readRehearsalReply(state.history.at(-1)[1]);else {window.speechSynthesis?.cancel();window.studentCoverOrb?.rehearsal(false);}};
document.querySelector("form").onsubmit=e=>{e.preventDefault();const t=el("message").value.trim();if(t && !pending)send(t);el("message").value=""};
el("clear").onclick=()=>{if(state.nicolasDemo){window.StudentCoverPartner?.clear();leaveNicolas();return;}window.StudentCoverPartner?.clear();chatVersion++;pending=false;stopCall(guided ? "Guided rehearsal" : "AI adviser · ready");state=blank();nextStage=false;window.speechSynthesis?.cancel();render()};
window.studentCoverPauseAdviser = (discard = false) => {
  if (discard) discardAdviserState = true;
  if (peer || stream || el("call").disabled) stopCall("Call ended. Your discussion was kept.");
  speaking=false;
  window.speechSynthesis?.cancel();
  window.studentCoverOrb?.rehearsal(false);
};
window.addEventListener("message", event => {
  if (window.parent === window || event.source !== parent || event.origin !== location.origin || event.data?.type !== "studentcover-pause-adviser") return;
  window.studentCoverPauseAdviser();
});
function returnToPlanner(useNotes=false) {
  if(window.parent===window){location.href="index.html";return;}
  const notes=useNotes && !state.nicolasDemo && !fromPlanner ? Object.fromEntries(["work","existing","activities","trip","priority"].map(key=>[key,state[key]])) : undefined;
  parent.postMessage({type:"adviser-close",notes},location.origin==="null"?"*":location.origin);
}
el("back").onclick=()=>returnToPlanner();
el("studentcover-home").addEventListener("click",e=>{
  if(window.parent===window || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)return;
  e.preventDefault();
  parent.postMessage({type:"adviser-home"},location.origin==="null"?"*":location.origin);
});
el("planner-handoff").hidden=window.parent===window;
el("import-to-planner").onclick=()=>returnToPlanner(true);
window.addEventListener("pagehide",()=>{stopCall("Call ended");window.speechSynthesis?.cancel()});render();

el("mute").onclick=()=>{
  const track=stream?.getAudioTracks()[0];
  if(track){track.enabled=!track.enabled;window.studentCoverOrb?.mute(!track.enabled);el("mute").textContent=track.enabled?"Mute microphone":"Unmute microphone";el("status").textContent=track.enabled?"AI call connected · microphone on":"AI call connected · microphone muted";}
};
el("demo").onclick=()=>{
  guided=!guided; window.studentCoverOrb?.end(); speaking=false;window.speechSynthesis?.cancel();
  el("sound").hidden=!guided;el("sound").textContent="Read replies aloud";
  el("demo").textContent=guided?"Back to AI adviser":"Practice with sample replies";
  el("status").textContent=guided?"Practice mode · scripted replies · no live AI":"AI follow-up chat";render();
};
el("letter").oninput=()=>{state.draft=el("letter").value.slice(0,2000);saveAdviserState()};
el("download").onclick=()=>{
  const file=URL.createObjectURL(new Blob([el("letter").value],{type:"text/plain"}));
  const link=document.createElement("a");link.href=file;link.download="studentcover-enquiry.txt";link.click();setTimeout(()=>URL.revokeObjectURL(file),1000);
};
async function showAvailability() {
  const version=attempt;
  let enabled=false;
  try { if(location.protocol!=="file:")enabled=(await fetch("/api/adviser").then(r=>r.json())).enabled; } catch {}
  if (state.nicolasDemo) el("status").textContent = state.rehearsal ? "Scripted Nicolas rehearsal · microphone off" : "Nicolas’s demo · completed consultation";
  if(version===attempt && !guided && !pending)el("status").textContent=enabled?"AI voice and follow-up chat ready":"Live voice isn’t configured. You can still try a scripted rehearsal.";
}
if(state.rehearsal) window.studentCoverOrb?.fallback("practice");
showAvailability();
