const el = id => document.getElementById(id);
const R = window.SCRules, T = window.SCTools;
const key = "studentcover.adviser.v2", oldKey = "studentcover.adviser.v1";
const welcome = "Hi, I’m Mila, StudentCover’s adviser. I can help you sort out health insurance and other cover for your time in Zurich. What’s your name?";
const params = new URLSearchParams(location.search);
// Same look as the planner: UZH theme when the student came from the UZH portal.
if (params.get("from") === "uzh") {
  document.body.dataset.theme = "uzh";
  document.querySelector("#tile-adviser img").src = "mila-uzh.svg";
}
function fresh() { const c = T.blankCase(); c.history.push(["Adviser", welcome]); return c; }
function load() {
  try {
    const stored = localStorage.getItem(key) ?? localStorage.getItem(oldKey);
    const c = T.migrateCase(JSON.parse(stored));
    if (c.history.length) return c;
  } catch {}
  return fresh();
}
let state = load();
let guided = false, pending = false, chatVersion = 0, deadline;
let peer, stream, channel, speaking = false, attempt = 0;
const chf = n => "CHF " + Math.round(n).toLocaleString("en-CH");
const formatDate = d => new Date(d + "T12:00:00").toLocaleDateString("en-GB", {dateStyle: "medium"});
const studentRole = () => "Student";
const displayRole = role => role === "Adviser" ? "Mila" : role === "Student" ? (state.name || "You") : role;

// ---------- Speaking glow: analyser on each audio stream, Realtime events as fallback ----------
let audioCtx = null, meters = [], frame = 0, adviserEvents = params.get("glow") === "events", fallbackTimer;
function setGlow(tile, on, level = 0.6) {
  tile.classList.toggle("speaking", on);
  tile.style.setProperty("--level", on ? Math.min(level, 1) : 0);
}
function startAudio() {
  try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume?.(); }
  catch { audioCtx = null; adviserEvents = true; }
}
function speakingGlow(mediaStream, tile) {
  if (!audioCtx) return null;
  try {
    const source = audioCtx.createMediaStreamSource(mediaStream), analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser); // not connected to the destination: the <audio> element plays the sound
    const meter = {tile, source, analyser, buf: new Uint8Array(analyser.fftSize), heardAt: 0};
    meters.push(meter);
    if (!frame) frame = requestAnimationFrame(tick);
    return meter;
  } catch { return null; }
}
function tick() {
  for (const m of meters) {
    m.analyser.getByteTimeDomainData(m.buf);
    let sum = 0;
    for (const v of m.buf) sum += (v - 128) * (v - 128);
    const rms = Math.sqrt(sum / m.buf.length);
    if (rms > 6) m.heardAt = performance.now();
    if (m.tile === el("tile-adviser") && adviserEvents) continue;
    setGlow(m.tile, rms > 6, rms / 30);
  }
  frame = requestAnimationFrame(tick);
}
function stopAudio() {
  cancelAnimationFrame(frame); frame = 0; clearTimeout(fallbackTimer);
  for (const m of meters) { try { m.source.disconnect(); } catch {} }
  meters = [];
  audioCtx?.close().catch(() => {}); audioCtx = null;
  adviserEvents = params.get("glow") === "events";
  for (const tile of document.querySelectorAll(".tile")) { setGlow(tile, false); tile.classList.remove("events"); }
}
// Realtime speaking events: used when the analyser hears nothing during the first 2 s of a response (Chrome quirk).
function adviserAudioEvent(type) {
  const tile = el("tile-adviser"), meter = meters.find(m => m.tile === tile);
  if (type === "output_audio_buffer.started") {
    if (adviserEvents || !meter) { tile.classList.add("events"); setGlow(tile, true); return; }
    const startedAt = performance.now();
    clearTimeout(fallbackTimer);
    fallbackTimer = setTimeout(() => {
      if (meter.heardAt < startedAt) { adviserEvents = true; tile.classList.add("events"); setGlow(tile, true); }
    }, 2000);
  }
  if (type === "output_audio_buffer.stopped" || type === "output_audio_buffer.cleared") {
    clearTimeout(fallbackTimer);
    if (adviserEvents || !meter) setGlow(tile, false);
  }
}
function studentSpeechEvent(type) {
  const tile = el("tile-student");
  if (meters.some(m => m.tile === tile)) return;
  tile.classList.add("events");
  setGlow(tile, type === "input_audio_buffer.speech_started");
}

// ---------- Conversation ----------
function speak(text) {
  if (!speaking || peer || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text), tile = el("tile-adviser");
  u.onstart = () => { tile.classList.add("events"); setGlow(tile, true); };
  u.onend = u.onerror = () => setGlow(tile, false);
  speechSynthesis.speak(u);
}
function say(role, message, sources) {
  state.history.push(sources?.length ? [role, message, [...new Set(sources)]] : [role, message]);
  state.history = state.history.slice(-80);
  if (role === "Adviser") { el("caption").textContent = message; speak(message); }
  render();
}
function tool(name, args, sources) {
  const result = T.runTool(name, args, state);
  state = result.case;
  if (result.source && sources) sources.push(result.source);
  return result.output;
}
function context() {
  const {history, ...caseData} = state;
  let recent = history.slice(-8).map(([role, text]) => [role, text.slice(0, 400)]);
  let out = JSON.stringify({case: caseData, history: recent});
  while (out.length > 9000 && recent.length) { recent = recent.slice(1); out = JSON.stringify({case: caseData, history: recent}); }
  if (out.length > 9000) out = JSON.stringify({case: {...caseData, draft: caseData.draft.slice(0, 500)}, history: recent});
  return out;
}

// ---------- Guided rehearsal: scripted story for a fictional student, every rule from the same tools ----------
function routeReply(o) {
  const parts = [o.title + ". " + o.body];
  if (o.docs.length) parts.push("Documents: " + o.docs.join("; ") + ".");
  if (o.deadline) parts.push("Apply within three months of arrival, so by " + formatDate(o.deadline) + ".");
  return parts.join(" ");
}
function rehearsal(input) {
  const t = input.toLowerCase().trim(), src = [];
  const reply = text => ({text, sources: src});
  const ask = () => {
    if (!state.name) return "What’s your name?";
    if (!state.policy) return "What health insurance do you have at home right now?";
    if (!state.work && !state.workNote) return "Do you do any paid work during your stay, including part-time jobs or internships?";
    if (!state.work) return "Is any of that work done physically in Switzerland, or only in Milan?";
    if (!state.level) return "What are you studying in Zurich, and where will you live?";
    if (!state.arrival) return "When do you arrive and when do you leave?";
    if (!state.trip) return "How long is your longest planned leisure trip during the semester?";
    if (!state.priority) return "When we compare offers, what matters more to you: the lowest price or a lower deductible?";
    if (!state.draft) return "Shall I draft an enquiry you can review and send yourself?";
    return "Anything else? You can ask me to explain your plan, or tell me if something changes.";
  };
  if (/internship|started? (a )?(job|work)|work(ing)? in (zurich|switzerland)|from zurich/.test(t) && state.policy) {
    const event = tool("life_event", {id: "job"}, src);
    tool("update_case", {field: "work", value: "Working in Switzerland"});
    if (/internship/.test(t)) tool("update_case", {field: "workNote", value: [state.workNote, "internship in Zurich"].filter(Boolean).join("; ")});
    const route = tool("health_route", {}, src);
    return reply("That changes things. " + event.text.split(". ").slice(0, 2).join(". ") + ". I’ve recorded paid work in Switzerland. " + route.title + ". " + ask());
  }
  if (/why|explain|summary|my plan/.test(t)) {
    const route = tool("health_route", {}, src);
    const facts = [route.title + ".", state.trip && tool("trip_check", {days: state.trip}, src).text,state.priority && "Your priority: " + state.priority + "."].filter(Boolean);
    return reply(facts.join(" ") + " " + ask());
  }
  if (/draft|enquiry|paperwork/.test(t)) {
    const route = T.runTool("health_route", {}, state).output;
    const question = route.id === "ehic" ? "Which documents do you need for my exemption with an EHIC, and can I apply online?"
      : route.id === "swiss" ? "I have started paid work in Switzerland. Which Swiss health insurance options and deadlines apply to me?"
      : "Which health-insurance documents do you need from me?";
    tool("draft_enquiry", {question});
    return reply("Your draft is on the shared screen. Review it and send it yourself to SVA Zurich or the relevant office. " + ask());
  }
  const named = input.match(/(?:i[’']?m|i am|my name is|call me)\s+([a-zà-ÿ][\wà-ÿ-]*)/i) || (!state.name && /^[a-zà-ÿ][\wà-ÿ-]{1,30}$/i.test(input.trim()) && [0, input.trim()]);
  if (!state.name && named) {
    const name = named[1][0].toUpperCase() + named[1].slice(1);
    tool("update_case", {field: "name", value: name});
    return reply("Nice to meet you, " + name + ". " + ask());
  }
  if (/ehic|ghic|state insurance|italian (card|insurance)/.test(t)) { tool("update_case", {field: "policy", value: R.POLICY.ehic}); return reply("Thanks, I’ve noted state health insurance with an EHIC. " + ask()); }
  if (/private (insurance|policy)/.test(t)) { tool("update_case", {field: "policy", value: R.POLICY.priv}); return reply("Noted: a private policy. " + ask()); }
  if (/no (current )?cover|don[’']?t have (any )?(cover|insurance)/.test(t)) { tool("update_case", {field: "policy", value: R.POLICY.none}); return reply("Noted: no current cover. " + ask()); }
  if (/only in (milan|italy)|not in switzerland/.test(t)) {
    tool("update_case", {field: "work", value: "No Swiss employment"});
    tool("update_case", {field: "workNote", value: (state.workNote || "Job") + ", only in Italy"});
    return reply("Got it: no paid work in Switzerland. " + ask());
  }
  if (/milan|saturday|weekend job/.test(t)) { tool("update_case", {field: "workNote", value: "Saturdays in Milan"}); return reply("Thanks. " + ask()); }
  if (/don[’']?t work|no paid work|study only|i study/.test(t)) { tool("update_case", {field: "work", value: "No Swiss employment"}); return reply("Understood, no paid work. " + ask()); }
  if (/\b(exchange|uzh|eth|master|bachelor|phd)\b/.test(t)) {
    tool("update_case", {field: "level", value: /phd/.test(t) ? "PhD" : /master/.test(t) ? "Master" : /bachelor/.test(t) ? "Bachelor" : "Exchange"});
    if (/zurich/.test(t)) tool("update_case", {field: "home", value: "Zurich"});
    return reply("Thanks. " + ask());
  }
  const iso = [...input.matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g)].map(m => m[1]);
  const dates = iso.length >= 2 ? iso : /1 sep\w* 2028.*28 feb\w* 2029/.test(t) ? ["2028-09-01", "2029-02-28"] : null;
  if (dates) {
    const a = T.runTool("update_case", {field: "arrival", value: dates[0]}, {...state, departure: ""});
    if (a.output.error) return reply("I couldn’t read those dates. Please use YYYY-MM-DD.");
    state = {...a.case, departure: ""};
    const d = tool("update_case", {field: "departure", value: dates[1]});
    if (d.error) return reply("Your departure needs to be after your arrival.");
    return reply("Thanks. Here is what applies to you. " + routeReply(tool("health_route", {}, src)) + " " + ask());
  }
  const days = t.match(/\b(\d{1,3})[ -]?days?\b/);
  if (days && Number(days[1]) > 0) {
    tool("update_case", {field: "trip", value: days[1]});
    const trip = tool("trip_check", {days: Number(days[1])}, src);
    return reply(trip.text + " " + ask());
  }
  if (/deductible|lowest price|cheap|fewest/.test(t)) {
    const priority = /deductible/.test(t) ? "Lower deductible" : /fewest/.test(t) ? "Fewest insurer contacts" : "Lowest price";
    tool("update_case", {field: "priority", value: priority});
    const offers = tool("compare_offers", {}, src);
    if (offers.error) return reply("I’ve saved your preference. I need your dates to compare offers. " + ask());
    const best = offers.offers[0];
    return reply("For " + offers.needs.join(" and ") + " over " + offers.months + " months, " + best.name + " fits best: " + chf(best.stay) + " for the stay with a " + chf(best.deductible) + " deductible. " + offers.reason + " These are fictional sample offers. " + ask());
  }
  return reply("The rehearsal follows one scripted story. Try a suggested reply, or start the AI call for an open conversation. " + ask());
}
function suggestions() {
  if (!state.name) return ["I’m Luca"];
  if (!state.policy) return ["I have an Italian EHIC", "I don’t have any cover"];
  if (!state.work && !state.workNote) return ["I work Saturdays in Milan", "I don’t work"];
  if (!state.work) return ["Only in Milan", "Some of it from Zurich"];
  if (!state.level) return ["Exchange at UZH, living in Zurich"];
  if (!state.arrival) return ["2028-09-01 to 2029-02-28"];
  if (!state.trip) return ["My longest trip is 31 days", "About 7 days"];
  if (!state.priority) return ["Lowest price", "Lower deductible"];
  if (!state.draft) return ["Draft my enquiry"];
  return state.work === "Working in Switzerland" ? ["Explain my plan", "Draft my enquiry"] : ["I’ve just started an internship in Zurich", "Explain my plan"];
}

// ---------- Sending ----------
async function send(t) {
  if (pending) return;
  if (channel?.readyState === "open") {
    channel.send(JSON.stringify({type: "conversation.item.create", item: {type: "message", role: "user", content: [{type: "input_text", text: t}]}}));
    channel.send(JSON.stringify({type: "response.create"})); say(studentRole(), t);
  } else if (guided) { say(studentRole(), t); const r = rehearsal(t); say("Adviser", r.text, r.sources); }
  else {
    const version = ++chatVersion;
    const prior = context();
    pending = true; el("status").textContent = "Mila is replying…"; say(studentRole(), t);
    try {
      const r = await fetch("/api/adviser/chat", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({message: t, context: prior}), signal: AbortSignal.timeout(60000)});
      const result = await r.json();
      if (!r.ok) throw Error(result.error || "Unable to reach the adviser.");
      if (version !== chatVersion) return;
      for (const update of result.updates || []) tool("update_case", update);
      say("Adviser", result.reply, result.sources);
      el("status").textContent = "AI follow-up chat";
    } catch (e) {
      if (version === chatVersion) el("status").textContent = "Message unanswered. " + e.message;
    } finally {
      if (version === chatVersion) { pending = false; render(); }
    }
  }
}

// ---------- Rendering ----------
function save() { try { localStorage.setItem(key, JSON.stringify(state)); } catch {} }
function row(dl, label, value, source) {
  if (!value) return;
  const dt = document.createElement("dt"), dd = document.createElement("dd");
  dt.textContent = label; dd.textContent = value;
  if (source) { const s = document.createElement("small"); s.className = "src"; s.textContent = "Source: " + source; dd.append(s); }
  dl.append(dt, dd);
}
function render() {
  save();
  const log = el("log"); log.replaceChildren();
  for (const [role, line, sources] of state.history) {
    const p = document.createElement("p"), b = document.createElement("b");
    b.textContent = displayRole(role); p.append(b, document.createTextNode(line));
    if (sources?.length) { const s = document.createElement("small"); s.className = "src"; s.textContent = "Source: " + sources.join("; "); p.append(s); }
    log.append(p);
  }
  log.scrollTop = log.scrollHeight;
  el("initial").textContent = state.name ? state.name[0].toUpperCase() : "?";
  el("student-label").textContent = (state.name || "Student") + " · You";
  el("plan-title").textContent = state.name ? state.name + "’s semester plan" : "Your semester plan";
  const dl = document.createElement("dl");
  el("plan").replaceChildren(dl);
  const known = state.policy || state.work || state.level;
  const route = known ? T.runTool("health_route", {}, state) : null;
  row(dl, "Name", state.name || "To discuss");
  row(dl, "Home insurance", state.policy || "To discuss");
  row(dl, "Work in Switzerland", [state.work, state.workNote].filter(Boolean).join(" · ") || "To discuss");
  row(dl, "Programme", state.level);
  row(dl, "Canton", state.home);
  row(dl, "Stay", state.arrival && (formatDate(state.arrival) + (state.departure ? " – " + formatDate(state.departure) : "")));
  if (route && state.policy) row(dl, "Health route", route.output.title + (route.output.deadline ? " · apply by " + formatDate(route.output.deadline) : ""), route.source);
  if (state.trip) { const trip = T.runTool("trip_check", {days: state.trip}, state); row(dl, "Travel", trip.output.text, trip.source); }
  row(dl, "Preference", state.priority);
  row(dl, "Cover to compare", state.needs.join(", "));
  row(dl, "Activities", state.activities);
  row(dl, "Existing cover", state.existing);
  const offers = state.arrival && state.departure ? T.runTool("compare_offers", {}, state) : null;
  el("comparison").hidden = !offers || !!offers.output.error;
  if (offers && !offers.output.error) {
    const o = offers.output;
    el("offer-note").textContent = o.needs.join(" + ") + " · " + o.months + " months · " + o.note;
    el("offers").replaceChildren(...o.offers.map(x => {
      const p = document.createElement("p");
      p.textContent = x.name + " · " + chf(x.stay) + " for the stay · " + chf(x.deductible) + " deductible";
      return p;
    }));
    el("offer-source").textContent = "Source: " + offers.source;
  }
  el("paper").hidden = !state.draft;
  if (document.activeElement !== el("letter")) el("letter").value = state.draft || "";
  document.querySelector("form button").disabled = pending || (el("call").disabled && channel?.readyState !== "open");
  el("call").setAttribute("aria-disabled", String(pending || el("call").disabled));
  el("demo").disabled = pending || el("call").disabled;
  const choices = el("choices"); choices.replaceChildren();
  if (peer || !guided) return;
  for (const label of suggestions()) { const b = document.createElement("button"); b.textContent = label; b.onclick = () => send(label); choices.append(b); }
}

// ---------- Live call ----------
function stopCall(message) {
  clearTimeout(deadline); el("mute").hidden = true; attempt++;
  if (peer) { peer.onconnectionstatechange = null; peer.close(); }
  peer = null; channel = null;
  stream?.getTracks().forEach(track => track.stop()); stream = null;
  stopAudio();
  document.querySelector("audio").srcObject = null; el("call").disabled = false; el("end").hidden = true; el("status").textContent = message; render();
}
el("call").onclick = async () => {
  if (pending) return;
  guided = false; speaking = false; el("sound").hidden = true; el("demo").textContent = "Use guided rehearsal";
  const current = ++attempt;
  startAudio(); // inside the click so the browser allows it
  deadline = setTimeout(() => { if (current === attempt) stopCall("Connection timed out. You can retry the call."); }, 35000);
  el("call").disabled = true; el("end").hidden = false; el("status").textContent = "Connecting…";
  render();
  try {
    if (!/^https?:$/.test(location.protocol)) throw Error("Live voice requires the local demo server.");
    const available = await fetch("/api/adviser").then(r => r.json());
    if (current !== attempt) return;
    if (!available.enabled) throw Error("Live voice needs a server API key. The guided rehearsal is ready.");
    const mic = await navigator.mediaDevices.getUserMedia({audio: true});
    if (current !== attempt) { mic.getTracks().forEach(t => t.stop()); return; }
    stream = mic; const pc = peer = new RTCPeerConnection(); render(); window.speechSynthesis?.cancel();
    speakingGlow(mic, el("tile-student"));
    pc.ontrack = e => {
      document.querySelector("audio").srcObject = e.streams[0];
      if (!adviserEvents) speakingGlow(e.streams[0], el("tile-adviser"));
    };
    pc.onconnectionstatechange = () => { if (["disconnected", "failed"].includes(pc.connectionState)) stopCall("Call disconnected. Continue in the AI follow-up chat."); };
    mic.getTracks().forEach(t => pc.addTrack(t, mic));
    const dc = channel = pc.createDataChannel("adviser");
    let awaitingToolResponse = false, callSources = [];
    dc.onclose = () => { if (current === attempt) stopCall("Call ended. Continue in follow-up chat."); };
    dc.onopen = () => { if (current !== attempt) return; clearTimeout(deadline); el("mute").hidden = false; el("mute").textContent = "Mute microphone"; render(); el("status").textContent = "AI call connected · microphone on"; dc.send(JSON.stringify({type: "response.create"})); };
    dc.onmessage = e => {
      if (current !== attempt) return;
      const m = JSON.parse(e.data);
      if (m.type === "response.done" && awaitingToolResponse) {
        awaitingToolResponse = false; dc.send(JSON.stringify({type: "response.create"}));
      }
      if (m.type === "error") el("status").textContent = m.error?.message || "Call event failed.";
      if (m.type.startsWith("output_audio_buffer.")) adviserAudioEvent(m.type);
      if (m.type === "input_audio_buffer.speech_started" || m.type === "input_audio_buffer.speech_stopped") studentSpeechEvent(m.type);
      if (m.type === "response.created") el("caption").textContent = "";
      if (m.type === "response.output_audio_transcript.delta" && m.delta) el("caption").textContent += m.delta;
      if (m.type === "conversation.item.input_audio_transcription.completed" && m.transcript) say(studentRole(), m.transcript);
      if (m.type === "response.output_audio_transcript.done" && m.transcript) { say("Adviser", m.transcript, callSources); callSources = []; }
      if (m.type === "response.function_call_arguments.done") {
        let output;
        try { output = tool(m.name, JSON.parse(m.arguments || "{}"), callSources); }
        catch { output = {error: "Arguments must be valid JSON"}; }
        render();
        dc.send(JSON.stringify({type: "conversation.item.create", item: {type: "function_call_output", call_id: m.call_id, output: JSON.stringify(output)}}));
        awaitingToolResponse = true;
      }
    };
    await pc.setLocalDescription(await pc.createOffer());
    const r = await fetch("/api/adviser", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({sdp: pc.localDescription.sdp, context: context()})});
    if (!r.ok) throw Error((await r.json()).error || "Voice service unavailable.");
    if (current === attempt) await pc.setRemoteDescription({type: "answer", sdp: await r.text()});
  } catch (e) { if (current === attempt) stopCall(e.message); }
};
el("end").onclick = () => stopCall("Call ended · continue in follow-up chat.");
el("sound").onclick = () => {
  speaking = !speaking; el("sound").textContent = speaking ? "Mute rehearsal" : "Read replies aloud";
  if (speaking) speak(state.history.at(-1)[1]); else { window.speechSynthesis?.cancel(); setGlow(el("tile-adviser"), false); }
};
document.querySelector("form").onsubmit = e => { e.preventDefault(); const t = el("message").value.trim(); if (t && !pending) send(t); el("message").value = ""; };
el("clear").onclick = () => {
  chatVersion++; pending = false; stopCall(guided ? "Guided rehearsal" : "AI adviser · ready");
  state = fresh(); el("caption").textContent = ""; window.speechSynthesis?.cancel();
  try { localStorage.removeItem(oldKey); } catch {}
  render();
};
el("back").onclick = () => { if (window.parent !== window) parent.postMessage({type: "adviser-close", priority: state.priority}, "*"); else location.href = "index.html" + location.search; };
window.addEventListener("pagehide", () => { stopCall("Call ended"); window.speechSynthesis?.cancel(); });
render();

el("mute").onclick = () => {
  const track = stream?.getAudioTracks()[0];
  if (track) { track.enabled = !track.enabled; el("mute").textContent = track.enabled ? "Mute microphone" : "Unmute microphone"; el("status").textContent = track.enabled ? "AI call connected · microphone on" : "AI call connected · microphone muted"; }
};
el("demo").onclick = () => {
  guided = !guided; speaking = false; window.speechSynthesis?.cancel(); setGlow(el("tile-adviser"), false);
  el("sound").hidden = !guided; el("sound").textContent = "Read replies aloud";
  el("demo").textContent = guided ? "Return to AI chat" : "Use guided rehearsal";
  el("status").textContent = guided ? "Guided rehearsal · scripted replies, same rules" : "AI follow-up chat"; render();
};
el("letter").oninput = () => { state.draft = el("letter").value.slice(0, 2000); save(); };
el("download").onclick = () => {
  const file = URL.createObjectURL(new Blob([el("letter").value], {type: "text/plain"}));
  const link = document.createElement("a"); link.href = file; link.download = "studentcover-enquiry.txt"; link.click(); setTimeout(() => URL.revokeObjectURL(file), 1000);
};
async function showAvailability() {
  const version = attempt;
  let enabled = false;
  try { if (location.protocol !== "file:") enabled = (await fetch("/api/adviser").then(r => r.json())).enabled; } catch {}
  if (version === attempt && !guided && !pending) el("status").textContent = enabled ? "AI voice and follow-up chat ready" : "Live AI requires the local server and its API key. Guided rehearsal is available.";
}
showAvailability();
