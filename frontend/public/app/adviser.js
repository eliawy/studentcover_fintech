const el = id => document.getElementById(id);
const key = "studentcover.adviser.v1";
const welcome = "Hi Maria. What will a normal week look like during your semester in Zurich?";
const blank = () => ({ history: [["Adviser", welcome]], work: "", trip: 0, priority: "", draft: "" });
let state = blank();
try { const old = JSON.parse(localStorage.getItem(key)); if (Array.isArray(old?.history)) state = { ...state, ...old }; } catch {}
let guided = false, pending = false, chatVersion = 0, deadline;
let peer, stream, channel, speaking = false, attempt = 0;
function say(role, message) {
  state.history.push([role, message]);
  state.history = state.history.slice(-80);
  if (speaking && !peer && role === "Adviser" && window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(message));
  render();
}
function rehearsal(input) {
  const t = input.toLowerCase();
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
    return "Understood. How long is your longest planned leisure trip during the semester?";
  }
  const days = t.match(/\b(\d{1,3})[ -]?days?\b/);
  if (days && Number(days[1]) > 0) {
    state.trip = Number(days[1]); return travel() + " When comparing offers, what matters more to you: price or a smaller deductible?";
  }
  if (/trip|travel|ski/.test(t)) return (state.trip ? travel() : "The fictional policy limits eligible European leisure trips to 30 days.") + " Specific activities, eligible expenses and dates still need checking against the wording.";
  if (/deductible|lowest price/.test(t)) {
    state.priority = t.includes("deductible") ? "Lower deductible" : "Lowest price";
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
  const {history, ...plan} = state;
  return JSON.stringify({ plan, history:history.slice(-8).map(([role, text]) => [role, text.slice(0,400)]) });
}
function applyUpdate({field, value}) {
  if (field === "trip") {
    if (!Number.isInteger(Number(value)) || Number(value) < 1 || Number(value) > 999) return false;
    state.trip = Number(value);
  } else {
    if (!["work","priority","activities","existing","draft"].includes(field) || typeof value !== "string") return false;
    if (field === "work" && state.work !== value) state.draft = "";
    state[field] = value.slice(0,600);
  }
  return true;
}
async function send(t) {
  if (pending) return;
  if (channel?.readyState === "open") {
    channel.send(JSON.stringify({type:"conversation.item.create",item:{type:"message",role:"user",content:[{type:"input_text",text:t}]}}));
    channel.send(JSON.stringify({type:"response.create"})); say("Maria",t);
  } else if (guided) { say("Maria",t); say("Adviser",rehearsal(t)); }
  else {
    const version = ++chatVersion;
    const prior = context();
    pending = true; el("status").textContent = "Adviser is replying…"; say("Maria", t);
    try {
      const r = await fetch("/api/adviser/chat", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:t,context:prior}),signal:AbortSignal.timeout(30000)});
      const result = await r.json();
      if (!r.ok) throw Error(result.error || "Unable to reach the adviser.");
      if (version !== chatVersion) return;
      for (const update of result.updates) applyUpdate(update);
      say("Adviser",result.reply); el("status").textContent = "AI follow-up chat";
    } catch(e) {
      if (version === chatVersion) el("status").textContent = "Message unanswered. " + e.message;
    } finally {
      if (version === chatVersion) { pending = false; render(); }
    }
  }
}
function render() {
  try { localStorage.setItem(key,JSON.stringify(state)); } catch {}
  const log = el("log"); log.replaceChildren();
  for (const [role,line] of state.history) {
    const p=document.createElement("p"), b=document.createElement("b");
    b.textContent=role; p.append(b,document.createTextNode(line)); log.append(p);
  }
  log.scrollTop=log.scrollHeight;
  const plan=el("plan"); plan.replaceChildren();
  const dl=document.createElement("dl"); plan.append(dl);
  for (const [label,value] of [["Employment",state.work || "To discuss"],["Travel",state.trip ? travel() : "Trip length to check"],["Preference",state.priority || "To discuss"],["Activities",state.activities],["Existing cover",state.existing]]) {
    if (!value) continue;
    const dt=document.createElement("dt"), dd=document.createElement("dd"); dt.textContent=label; dd.textContent=value; dl.append(dt,dd);
  }
  const choices=el("choices"); choices.replaceChildren();
  el("paper").hidden = !state.draft;
  if (document.activeElement !== el("letter")) el("letter").value = state.draft || "";
  el("comparison").hidden = !state.priority;
  const offers = [["Separate",41,300],["Campus Essentials",53,200],["Campus Plus",71,100]];
  if (state.priority === "Lower deductible") offers.reverse();
  el("offers").replaceChildren(...offers.map(([name,cost,deductible]) => {
    const p=document.createElement("p"); p.textContent=name+" · CHF "+cost+" for the stay · CHF "+deductible+" deductible"; return p;
  }));
  document.querySelector("form button").disabled = pending || (el("call").disabled && channel?.readyState !== "open");
  el("call").setAttribute("aria-disabled",String(pending || el("call").disabled));
  el("demo").disabled = pending || el("call").disabled;
  if (peer || !guided) return;
  let options;
  if (!state.work) options=["I work Saturdays in Milan","I study only"];
  else if (state.work.includes("location to confirm")) options=["Only in Milan","I work in Switzerland too"];
  else if (state.work.startsWith("Swiss employment —")) options=["I start on 2029-01-15","Draft my enquiry"];
  else if (!state.trip) options=["7 days","31 days"];
  else if (!state.priority) options=["Lowest price","Lower deductible"];
  else options=["Explain my plan","I started an internship in Zurich","Draft my enquiry"];
  for(const label of options){const b=document.createElement("button");b.textContent=label;b.onclick=()=>send(label);choices.append(b);}
}
function stopCall(message) {
  clearTimeout(deadline); el("mute").hidden=true; attempt++; if(peer){peer.onconnectionstatechange=null;peer.close()} peer=null;channel=null;
  stream?.getTracks().forEach(track=>track.stop());stream=null;
  document.querySelector("audio").srcObject=null;el("call").disabled=false;el("end").hidden=true;el("status").textContent=message;render();
}
el("call").onclick=async()=>{
  if(pending)return;
  guided=false;speaking=false;el("sound").hidden=true;el("demo").textContent="Use guided rehearsal";
  const current=++attempt;
  deadline=setTimeout(()=>{if(current===attempt)stopCall("Connection timed out. You can retry the call.");},35000);
  el("call").disabled=true;el("end").hidden=false;el("status").textContent="Connecting…";
  render();
  try {
    if(!/^https?:$/.test(location.protocol)) throw Error("Live voice requires the local demo server.");
    const available=await fetch("/api/adviser").then(r=>r.json());
    if(current!==attempt)return;
    if(!available.enabled)throw Error("Live voice needs a server API key. The guided rehearsal is ready.");
    const mic=await navigator.mediaDevices.getUserMedia({audio:true});
    if(current!==attempt){mic.getTracks().forEach(t=>t.stop());return}
    stream=mic; const pc=peer=new RTCPeerConnection();render();window.speechSynthesis?.cancel();
    pc.ontrack=e=>document.querySelector("audio").srcObject=e.streams[0];
    pc.onconnectionstatechange=()=>{if(["disconnected","failed"].includes(pc.connectionState))stopCall("Call disconnected. Continue in the AI follow-up chat.")};
    mic.getTracks().forEach(t=>pc.addTrack(t,mic));
    const dc=channel=pc.createDataChannel("adviser");
    let awaitingToolResponse = false;
    dc.onclose=()=>{if(current===attempt)stopCall("Call ended. Continue in follow-up chat.");};
    dc.onopen=()=>{if(current!==attempt)return;clearTimeout(deadline);el("mute").hidden=false;el("mute").textContent="Mute microphone";render();el("status").textContent="AI call connected · microphone on";dc.send(JSON.stringify({type:"response.create"}))};
    dc.onmessage=e=>{
      if(current!==attempt)return;
      const m=JSON.parse(e.data);
      if(m.type==="response.done" && awaitingToolResponse){
        awaitingToolResponse=false; dc.send(JSON.stringify({type:"response.create"}));
      }
      if(m.type==="error") el("status").textContent=m.error?.message || "Call event failed.";
      if(m.type==="conversation.item.input_audio_transcription.completed" && m.transcript) say("Maria",m.transcript);
      if(m.type==="response.output_audio_transcript.done" && m.transcript) say("Adviser",m.transcript);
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
  }catch(e){if(current===attempt)stopCall(e.message)}
};
el("end").onclick=()=>stopCall("Call ended · continue in follow-up chat.");
el("sound").onclick=()=>{speaking=!speaking;el("sound").textContent=speaking?"Mute rehearsal":"Read replies aloud";if(speaking && !peer && window.speechSynthesis)speechSynthesis.speak(new SpeechSynthesisUtterance(state.history.at(-1)[1]));else window.speechSynthesis?.cancel()};
document.querySelector("form").onsubmit=e=>{e.preventDefault();const t=el("message").value.trim();if(t && !pending)send(t);el("message").value=""};
el("clear").onclick=()=>{chatVersion++;pending=false;stopCall(guided ? "Guided rehearsal" : "AI adviser · ready");state=blank();window.speechSynthesis?.cancel();render()};
el("back").onclick=()=>{if(window.parent !== window)parent.postMessage({type:"adviser-close",priority:state.priority},"*");else location.href="index.html"};
window.addEventListener("pagehide",()=>{stopCall("Call ended");window.speechSynthesis?.cancel()});render();

el("mute").onclick=()=>{
  const track=stream?.getAudioTracks()[0];
  if(track){track.enabled=!track.enabled;el("mute").textContent=track.enabled?"Mute microphone":"Unmute microphone";el("status").textContent=track.enabled?"AI call connected · microphone on":"AI call connected · microphone muted";}
};
el("demo").onclick=()=>{
  guided=!guided; speaking=false;window.speechSynthesis?.cancel();
  el("sound").hidden=!guided;el("sound").textContent="Read replies aloud";
  el("demo").textContent=guided?"Return to AI chat":"Use guided rehearsal";
  el("status").textContent=guided?"Guided rehearsal · scripted replies":"AI follow-up chat";render();
};
el("letter").oninput=()=>{state.draft=el("letter").value.slice(0,2000);try{localStorage.setItem(key,JSON.stringify(state))}catch{}};
el("download").onclick=()=>{
  const file=URL.createObjectURL(new Blob([el("letter").value],{type:"text/plain"}));
  const link=document.createElement("a");link.href=file;link.download="studentcover-enquiry.txt";link.click();setTimeout(()=>URL.revokeObjectURL(file),1000);
};
async function showAvailability() {
  const version=attempt;
  let enabled=false;
  try { if(location.protocol!=="file:")enabled=(await fetch("/api/adviser").then(r=>r.json())).enabled; } catch {}
  if(version===attempt && !guided && !pending)el("status").textContent=enabled?"AI voice and follow-up chat ready":"Live AI requires the local server and its API key. Guided rehearsal is available.";
}
showAvailability();
