// StudentCover for your own case: the same screens as the presentation case, driven by the
// student's own answers. Three ways to talk: live voice or chat with the visitor's own OpenAI key, or guided
// questions without any key. Everything is stored in this browser only.
(() => {
  "use strict";
  const R = window.SCOpen, $ = id => document.getElementById(id);
  const KEY = "studentcover.open.v1";
  const ICON = {
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M3 13h18"/>',
    key: '<circle cx="8" cy="14" r="4"/><path d="M11 11l9-9M17 5l2 2M15 7l2 2"/>',
    plane: '<path d="M10 14L3 11l1-2 8 1 5-5c1-1 3-1 3 0s0 2-1 3l-5 5 1 8-2 1-3-7-3 3v3l-2 1-1-4-4-1 1-2h3z"/>',
    umbrella: '<path d="M3 12a9 9 0 0 1 18 0z"/><path d="M12 12v7a2 2 0 0 0 4 0"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>',
    check: '<path d="M5 12l4 4 10-10"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>'
  };
  const icon = (n, cls = "") => `<svg viewBox="0 0 24 24" class="${cls}">${ICON[n] || ""}</svg>`;
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const realToday = new Date().toISOString().slice(0, 10);

  /* ---------- state ---------- */
  const fresh = () => ({
    view: "consult", f: {}, p: {}, transcript: [], consultDone: false, planSeen: false, mode: "",
    docs: {}, opened: false, sent: false, received: false, decision: false, ref: "", sentAt: "", routeAtSubmit: "",
    liab: null, basic: null, chat: [], unread: 0, inbox: [], clock: 0, history: [], askHours: false
  });
  let st = fresh(), resetting = false;
  try { const saved = JSON.parse(localStorage.getItem(KEY)); if (saved && saved.f) st = { ...st, ...saved }; } catch {}
  const save = () => { if (!resetting) try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
  const today = () => R.addDays(realToday, st.clock);
  const files = {}; // File objects for this tab only

  /* ---------- navigation ---------- */
  const titles = {
    consult: ["Adviser", "Talk to your adviser"], plan: ["My plan", "Your semester in Switzerland"],
    request: ["Requests", "Your applications"], case: ["Inbox", "Your case"], docs: ["Documents", "Your documents"]
  };
  function go(view, fromHistory) {
    if (!titles[view]) view = "consult";
    if (view !== "consult") stopVoice();
    if (!fromHistory && location.hash.slice(1) !== view) history.pushState({ view }, "", "#" + view);
    st.view = view;
    for (const v of Object.keys(titles)) $("view-" + v).hidden = v !== view;
    document.querySelectorAll(".nav").forEach(b => b.dataset.go === view ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
    $("crumb").textContent = titles[view][0]; $("title").textContent = titles[view][1];
    $("back-plan").hidden = !["request", "case", "docs"].includes(view) || !st.consultDone;
    if (view === "plan") { if (st.consultDone) st.planSeen = true; renderPlan(); }
    if (view === "request") renderRequest();
    if (view === "case") { st.unread = 0; renderCase(); openChat(); }
    if (view === "docs") renderDocs();
    renderChrome(); save(); window.scrollTo(0, 0);
    if (view === "consult") requestAnimationFrame(fitCall);
  }
  document.addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (b) { e.preventDefault(); go(b.dataset.go); } });
  // The browser's back and forward buttons move between the app's views.
  window.addEventListener("popstate", () => go(location.hash.slice(1) || "consult", true));

  function renderChrome() {
    const f = st.f, r = R.route(f);
    $("nav-plan-dot").hidden = !(st.consultDone && !st.planSeen);
    $("nav-inbox-badge").hidden = !st.unread; $("nav-inbox-badge").textContent = st.unread;
    $("bell-badge").hidden = !st.unread; $("bell-badge").textContent = st.unread;
    const initials = (f.name || "").split(/\s+/).filter(Boolean).map(x => x[0]).slice(0, 2).join("").toUpperCase();
    $("me-initials").textContent = initials || "?";
    $("me-name").textContent = f.name || "Your case";
    $("me-sub").textContent = [f.uni, f.country && R.countryName(f.country)].filter(Boolean).join(" · ") || "Classroom prototype";
    const dm = $("deadline-mini");
    dm.hidden = !st.consultDone || (!r.deadline && !st.decision) || r.kind === "none";
    if (st.decision) dm.innerHTML = `<small>Exemption valid until</small><b>${R.fmt(f.end)}</b><span>${esc(r.authShort)}</span>`;
    else if (st.sent) dm.innerHTML = `<small>Application</small><b>With ${esc(r.authShort)}</b><span>Submitted ${R.fmt(st.sentAt)}</span>`;
    else if (st.basic) dm.innerHTML = `<small>${st.basic.pkg ? "Student package" : "Basic insurance"}</small><b>${esc(st.basic.insurer)}</b><span>Applied ${R.fmt(st.basic.date)}</span>`;
    else dm.innerHTML = `<small>Next deadline</small><b>${R.fmt(r.deadline)}</b><span>Health insurance</span>`;
    $("start-over").hidden = !(st.transcript.length || Object.keys(st.f || {}).length);
    const on = SCKey.has();
    $("ai-status").dataset.on = on ? "1" : "";
    $("ai-status-text").textContent = on ? "AI on · your key" : "No AI key · guided mode";
    document.querySelectorAll("[data-needs-key]").forEach(b => b.dataset.locked = on ? "" : "1");
    $("mode-note").hidden = on && st.consultDone;
    $("howto").hidden = st.consultDone;
    $("chat-sub").textContent = on ? "AI answers with your case · your key" : "Scripted answers · add a key for AI";
  }
  $("bell").onclick = () => go("case");

  /* ---------- facts ---------- */
  function renderFacts(flash = []) {
    const s = R.summaries(st.f), fl = R.flags(st.f);
    $("facts").innerHTML = R.facts.map(x => {
      const v = s[x.key], flag = fl[x.key];
      return `<div class="fact ${v ? "filled" : ""} ${flag ? "flagged" : ""} ${flash.includes(x.key) ? "flash" : ""}" data-fact="${x.key}" role="button" tabindex="0"><span class="ic">${icon(x.icon)}</span><div><dt>${x.label}</dt><dd>${v ? esc(v) : "Not discussed yet"}</dd></div><span class="st">${v ? esc(flag || "✓") : ""}</span></div>`;
    }).join("");
    const n = R.known(st.f);
    $("cf-bar").style.width = (n / R.facts.length * 100) + "%";
    $("cf-count").textContent = n + " of " + R.facts.length + " facts";
    $("finish").hidden = !(st.mode && st.mode !== "guided" && R.complete(st.f) && !st.consultDone);
    renderPreview();
  }
  // "Route so far": the rules engine's current reading of the case, updated after every answer.
  let lastPreview = "";
  function renderPreview() {
    const box = $("route-live"); if (!box) return;
    const p = R.preview(st.f), key = p.title + "|" + p.note;
    box.hidden = !st.f.country && !st.mode;
    box.dataset.tone = p.tone;
    $("rl-label").textContent = st.consultDone ? "Your route" : "Route so far";
    if (key === lastPreview) return;
    $("rl-title").textContent = p.title; $("rl-note").textContent = p.note;
    if (lastPreview) { box.classList.remove("changed"); void box.offsetWidth; box.classList.add("changed"); }
    lastPreview = key;
  }
  // Edit a fact directly: the plan and forms follow.
  const OPTS = {
    purpose: [["exchange", "Exchange semester"], ["degree", "Full degree"], ["phd", "Doctorate (PhD)"], ["other", "Not here to study"]],
    cover: [["statutory", "Statutory (public) with EHIC"], ["family", "Co-insured through parents' public insurance"], ["package", "Swiss student package"], ["private", "Private, student or travel insurance"], ["none", "No insurance"], ["unsure", "Not sure"]],
    work: [["none", "No paid work"], ["planned", "Possibly later"], ["yes", "Yes, paid work in Switzerland"]],
    housing: [["shared", "Shared flat"], ["alone", "Own flat"], ["residence", "Student residence"], ["family", "With family or friends"]],
    place: [["city", "City of Zurich"], ["canton", "Elsewhere in the canton of Zurich"], ["other", "Another canton"]],
    permit: [["have", "Issued"], ["applied", "Applied, not issued yet"], ["none", "Not applied yet"]],
    workWhere: [["ch", "Only in Switzerland, one employer"], ["complex", "Partly abroad, remote or several employers"]],
    liability: [["own", "Own Swiss policy"], ["flatmate", "Named in a flatmate's household policy"], ["parents", "Through parents abroad"], ["none", "None"], ["unsure", "Not sure"]]
  };
  const FACT_FIELDS = {
    you: [["name", "Name"], ["country", "Main home country"]],
    stay: [["purpose", "Why you are here", "select"], ["uni", "University"], ["arrival", "Arrival", "date"], ["end", "End of stay", "date"]],
    cover: [["cover", "Type", "select"], ["insurer", "Insurer"]],
    work: [["work", "Paid work in Switzerland", "select"], ["hours", "Hours per week", "number"], ["employer", "Employer"], ["workWhere", "Where you work", "select"]],
    housing: [["housing", "Housing", "select"], ["flatmates", "Flatmates", "number"], ["place", "Where", "select"], ["town", "Town or district"]],
    permit: [["permit", "Residence permit", "select"]],
    travel: [["travel", "Trips planned"]],
    liability: [["liability", "Liability insurance", "select"]]
  };
  let editing = "";
  function editFact(key) {
    editing = key;
    $("fact-title").textContent = "Change: " + R.facts.find(x => x.key === key).label.toLowerCase();
    $("fact-fields").innerHTML = FACT_FIELDS[key].map(([k, label, type]) => {
      const v = k === "country" ? R.countryName(st.f.country) : st.f[k] ?? "";
      const input = type === "select"
        ? `<select name="${k}"><option value="">Not discussed</option>${OPTS[k].map(([o, l]) => `<option value="${o}" ${v === o ? "selected" : ""}>${l}</option>`).join("")}</select>`
        : `<input name="${k}" type="${type || "text"}" value="${esc(v)}">`;
      return `<label class="field"><span>${label}</span>${input}</label>`;
    }).join("");
    $("dlg-fact").showModal();
  }
  $("facts").addEventListener("click", e => { const d = e.target.closest("[data-fact]"); if (d) editFact(d.dataset.fact); });
  $("facts").addEventListener("keydown", e => { const d = e.target.closest("[data-fact]"); if (d && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); editFact(d.dataset.fact); } });
  $("fact-form").onsubmit = e => {
    e.preventDefault();
    const before = R.route(st.f).id;
    for (const el of $("fact-fields").querySelectorAll("[name]")) {
      const k = el.name, v = el.value.trim();
      if (!v) { if (k !== "country") delete st.f[k]; continue; }
      R.applyField(st.f, k, v);
    }
    $("dlg-fact").close();
    changed([editing], before);
  };
  // After any fact change: redraw, and react if the health route changed after submitting.
  function changed(keys, before) {
    if (st.consultDone && st.f.work === "yes" && !st.f.jobStart) st.f.jobStart = today();
    renderFacts(keys);
    const after = R.route(st.f);
    if (before && before !== after.id && st.consultDone) {
      if (st.sent) {
        st.history.push({ route: st.routeAtSubmit, ref: st.ref, sentAt: st.sentAt, decision: st.decision });
        Object.assign(st, { opened: false, sent: false, received: false, decision: false, ref: "", sentAt: "" });
      }
      addMail({ id: "route-" + Date.now(), from: "SC", subject: "Your health insurance route changed", sm: after.short, date: today(), en: [after.title, after.detail, "Your plan and requests are updated. Check them before the deadline."] });
      toast("SC", "Your health insurance route changed", after.short, () => go("plan"));
    }
    renderChrome(); save();
    if (st.view === "plan") renderPlan();
    if (st.view === "request") renderRequest();
    if (st.view === "case") renderCase();
  }

  /* ---------- consultation ---------- */
  const tr = $("transcript"), stage = $("stage"), label = $("stage-label"), caption = $("live-caption");
  function bubble(kind, who, html) {
    const d = document.createElement("div"); d.className = "msg " + kind; d.innerHTML = `<small>${esc(who)}</small>${html}`;
    tr.append(d); tr.scrollTop = tr.scrollHeight; return d;
  }
  // Keep the newest message in view when the area above or below the transcript changes size.
  if (window.ResizeObserver) new ResizeObserver(() => { tr.scrollTop = tr.scrollHeight; }).observe(tr);
  // Label on the notes that follow guided answers: only the rule engine runs here, never AI.
  const ruleLabel = () => SCKey.has() ? "Rule engine only · guided mode" : "Rule engine only · no AI key";
  // The first rule note without a key says what an AI key would add.
  function ruleBubble(who, text) {
    const d = bubble("rule", who, esc(text));
    if (!SCKey.has() && !tr.querySelector(".rule-nudge")) {
      d.insertAdjacentHTML("beforeend", `<p class="rule-nudge">Add an API key for the full experience: the AI then understands your answers in your own words and asks its own follow-up questions. <button class="link" type="button" data-open-key>Add a key</button></p>`);
      tr.scrollTop = tr.scrollHeight;
    }
    return d;
  }
  const meName = () => (st.f.name || "You").split(" ")[0];
  function say(kind, text) {
    const who = kind === "adv" || kind === "adv sum" ? "Adviser" : kind === "rule" ? ruleLabel() : kind === "profile" ? "Example answer" : meName();
    st.transcript.push([kind, who, text]); kind === "rule" ? ruleBubble(who, text) : bubble(kind, who, esc(text)); save();
  }
  // Three dots while the adviser "writes": a short, honest pause before each line.
  function typing(ms) {
    const d = document.createElement("div"); d.className = "msg adv typing"; d.setAttribute("aria-label", "Adviser is writing");
    d.innerHTML = "<i></i><i></i><i></i>"; tr.append(d); tr.scrollTop = tr.scrollHeight;
    return new Promise(r => setTimeout(() => { d.remove(); r(); }, ms));
  }
  // On phones the keyboard would cover the chips and pull the page away, so only desktops focus the input.
  const focusInput = () => { if (!matchMedia("(max-width:760px), (pointer:coarse)").matches) $("type-input").focus({ preventScroll: true }); };
  function renderTranscript() {
    tr.innerHTML = "";
    for (const [k, w, t] of st.transcript) k === "rule" ? ruleBubble(ruleLabel(), t) : bubble(k, w, esc(t));
    if (st.consultDone) planButton();
  }
  function planButton() {
    if (tr.querySelector(".next-cta")) return;
    const d = document.createElement("div"); d.className = "next-cta";
    d.innerHTML = `<button class="primary lg" data-go="plan">See your plan ${icon("arrow")}</button>`;
    tr.append(d); tr.scrollTop = tr.scrollHeight;
  }
  // During a call the card fills the window: only the transcript scrolls, so the newest message and the buttons stay visible.
  const callCard = document.querySelector("#view-consult .call") || document.querySelector(".call");
  function fitCall() {
    if (!callCard || !callCard.classList.contains("live") || callCard.offsetParent === null) return;
    if (matchMedia("(max-width:760px)").matches) { callCard.style.height = ""; return; }
    const top = callCard.getBoundingClientRect().top + scrollY;
    const below = innerHeight - top - 18;
    // Short windows (banner + title above): give the call the whole window and scroll it to the top.
    if (below < 580) { callCard.style.height = Math.max(460, innerHeight - 24) + "px"; scrollTo({ top: top - 12 }); }
    else callCard.style.height = below + "px";
    tr.scrollTop = tr.scrollHeight;
  }
  addEventListener("resize", fitCall);
  function setMode(m, text) {
    stage.dataset.mode = m; if (text !== undefined) label.textContent = text;
    // Guided mode listens by voice too: only while it is the student's turn, never while the adviser speaks.
    if (m === "listening" && st.mode === "guided" && waiting) guidedListen(); else guidedHush();
  }
  let voiceOn = true;
  $("voice-toggle").onclick = () => { voiceOn = !voiceOn; $("voice-toggle").textContent = voiceOn ? "Voice on" : "Voice off"; $("voice-toggle").setAttribute("aria-pressed", voiceOn); if (!voiceOn) stopVoice(); if (call) { const a = $("remote-audio"); a.muted = !voiceOn; } };
  // Guided mode speaks with recorded clips (app/voice/open/<id>.mp3, a neural voice rendered offline),
  // never with the browser's robotic speech. Lines without a clip are shown, not spoken.
  let clip = null;
  function stopVoice() { if (clip) { clip.pause(); clip = null; } }
  // The orb follows the adviser's voice: a level meter on the recorded clip or the AI's audio, else a gentle pulse.
  let actx = null, meter = null, meterBuf = null, pulse = 0;
  function meterOn(connect) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      const an = actx.createAnalyser(); an.fftSize = 512; connect(an);
      meter = an; meterBuf = new Uint8Array(an.fftSize);
    } catch { meter = null; }
  }
  // Listening: the same sound bars and green "hearing you" state as the demo. In the AI call they follow
  // the microphone; in guided mode (typing, no mic) they breathe gently.
  const bars = Array.from({ length: 32 }, () => { const i = document.createElement("i"); $("wave").append(i); return i; });
  let micMeter = null, micBuf = null, lastHeard = 0;
  function micMeterOn(stream) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      micMeter = actx.createAnalyser(); micMeter.fftSize = 1024; micBuf = new Uint8Array(micMeter.fftSize);
      actx.createMediaStreamSource(stream).connect(micMeter);
    } catch { micMeter = null; }
  }
  (function orbLoop() {
    let lvl = 0;
    const now = performance.now();
    if (stage.dataset.mode === "listening") {
      if (micMeter) {
        micMeter.getByteTimeDomainData(micBuf); let sum = 0; for (const v of micBuf) sum += ((v - 128) / 128) ** 2;
        const rms = Math.sqrt(sum / micBuf.length); lvl = Math.min(1, rms * 10);
        bars.forEach((b, i) => { const v = micBuf[Math.floor(i * micBuf.length / bars.length)]; b.style.setProperty("--h", Math.max(.07, Math.min(1, Math.abs(v - 128) / 26 + rms * 2.5)).toFixed(2)); });
        if (rms > .022) lastHeard = now;
      } else { const t = now / 180; bars.forEach((b, i) => b.style.setProperty("--h", (.08 + .1 * Math.abs(Math.sin(t + i))).toFixed(2))); }
      stage.dataset.hearing = micMeter && now - lastHeard < 700 ? "1" : "";
    } else stage.dataset.hearing = "";
    if (stage.dataset.mode === "speaking") {
      if (meter) { meter.getByteTimeDomainData(meterBuf); let sum = 0; for (const v of meterBuf) sum += ((v - 128) / 128) ** 2; lvl = Math.min(1, Math.sqrt(sum / meterBuf.length) * 7); }
      if (!meter || (!clip && !call)) { pulse += .16; lvl = Math.max(lvl, .3 + .3 * Math.abs(Math.sin(pulse)) * Math.abs(Math.sin(pulse * .37))); }
    }
    stage.style.setProperty("--lvl", lvl.toFixed(3));
    requestAnimationFrame(orbLoop);
  })();
  function speak(text, id) {
    return new Promise(resolve => {
      stopVoice();
      if (!voiceOn || !id) return setTimeout(resolve, 300);
      const a = new Audio("voice/open/" + id + ".mp3"); clip = a;
      meterOn(an => { const src = actx.createMediaElementSource(a); src.connect(an); an.connect(actx.destination); });
      const done = () => { clearTimeout(guard); if (clip === a) clip = null; resolve(); };
      const guard = setTimeout(done, 15000);
      a.onended = a.onerror = done;
      a.play().catch(done);
    });
  }
  let timerStart = 0, timerId = 0;
  const tick = () => { const s = Math.floor((Date.now() - timerStart) / 1000); $("call-time").textContent = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
  function begin(mode, sub) {
    st.mode = mode; save();
    stage.dataset.started = "1"; $("call-foot").hidden = false; $("call-sub").textContent = sub;
    callCard.classList.add("live"); fitCall();
    timerStart = Date.now(); clearInterval(timerId); tick(); timerId = setInterval(tick, 1000); $("rec").hidden = false;
  }
  function needKey(then) {
    if (SCKey.has()) return true;
    openSettings("Add your OpenAI API key to talk to the adviser with AI. Or close this and choose Guided questions.", then);
    return false;
  }

  /* guided questions, no key needed */
  var qi = -1, waiting = false;
  const questionText = q => typeof q.q === "function" ? q.q(st.f.name) : q.q;
  function nextQuestion() {
    qi++;
    while (qi < R.questions.length && R.questions[qi].when && !R.questions[qi].when(st.f)) qi++;
    st.qi = qi; save();
    if (qi >= R.questions.length) return buildPlan().then(() => finish());
    const q = R.questions[qi], text = questionText(q), mine = qi;
    guidedProgress();
    setMode("thinking", "Adviser is writing…");
    typing(qi === 0 ? 700 : 520).then(() => {
      if (qi !== mine || st.mode !== "guided") return;
      setMode("speaking", "Adviser speaking"); say("adv", text);
      renderQuick(q);
      speak(text, q.id).then(() => { if (waiting) setMode("listening", "Your turn"); });
      waiting = true;
      $("type-input").placeholder = q.placeholder || "Type your answer…";
      focusInput();
    });
  }
  // "Question 4 of 12": the total follows the answers, since some questions only apply to some cases.
  function guidedProgress() {
    const open = R.questions.map((q, i) => i).filter(i => !R.questions[i].when || R.questions[i].when(st.f));
    const n = open.filter(i => i <= qi).length;
    $("call-sub").textContent = `Question ${Math.max(1, n)} of ${open.length} · rules-based, no AI`;
  }
  // Before the summary, the rules engine visibly works through the case.
  function buildPlan() {
    waiting = false; renderQuick(null); setMode("thinking", "Building your plan…");
    const p = R.plan(st.f, today()), r = p.route;
    const steps = [
      ["Checking your route", r.short],
      ["Working out your deadline", r.deadline && r.kind !== "none" ? R.fmt(r.deadline) : "No Swiss deadline"],
      ["Preparing forms and offers", p.items.length + " items in your plan"]
    ];
    const d = document.createElement("div"); d.className = "msg build";
    d.innerHTML = `<small>Rule check · building your plan</small><ol>${steps.map(([a, b]) => `<li><span class="tick"></span><b>${esc(a)}</b><em>${esc(b)}</em></li>`).join("")}</ol>`;
    tr.append(d); tr.scrollTop = tr.scrollHeight;
    const lis = [...d.querySelectorAll("li")];
    return new Promise(res => {
      let i = 0;
      const step = () => { if (i) lis[i - 1].classList.replace("run", "ok"); if (i === lis.length) return setTimeout(res, 350); lis[i].classList.add("run"); i++; setTimeout(step, 650); };
      step();
    });
  }
  function renderQuick(q) {
    const box = $("quick");
    if (!q) { box.innerHTML = ""; return; }
    if (q.input === "date") {
      const val = q.id === "end" && st.f.arrival ? R.addMonths(st.f.arrival, 5) : q.id === "arrival" ? today() : "";
      box.innerHTML = `<input type="date" id="q-date" value="${val}" aria-label="Date"><button class="chip" id="q-date-ok">Use this date</button>`;
      $("q-date-ok").onclick = () => { const v = $("q-date").value; if (v) answerGuided(R.fmt(v), v); };
      return;
    }
    box.innerHTML = (q.chips || []).map(c => `<button class="chip" type="button">${esc(c)}</button>`).join("");
    box.querySelectorAll(".chip").forEach(b => b.onclick = () => answerGuided(b.textContent));
  }
  function answerGuided(text, raw) {
    if (!waiting) return;
    waiting = false; stopVoice();
    const q = R.questions[qi]; say("me", text);
    const problem = q.validate && q.validate(raw || text);
    if (problem) { setMode("thinking", "Adviser is thinking…"); setTimeout(() => { say("adv", problem); waiting = true; setMode("speaking", "Adviser speaking"); speak(problem, q.id === "name" ? "retryname" : "").then(() => { if (waiting) setMode("listening", "Your turn"); }); focusInput(); }, 400); return; }
    const before = JSON.stringify(R.summaries(st.f));
    q.apply(st.f, raw || text);
    const now = R.summaries(st.f), flash = Object.keys(now).filter(k => JSON.stringify(now[k]) !== JSON.stringify(JSON.parse(before)[k]));
    renderFacts(flash); renderChrome(); save();
    setMode("thinking", "Adviser is thinking…");
    const note = R.insight(q.id, st.f);
    if (!note) return setTimeout(nextQuestion, 450);
    setTimeout(() => { if (st.mode !== "guided") return; say("rule", note); setTimeout(nextQuestion, Math.min(1600, 500 + note.length * 9)); }, 380);
  }
  // What changes with an AI key: only the conversation. The same rules decide the route in both modes.
  const keyCompare = () => `<div class="key-compare"><div><b>This mode: no AI</b><p>Fixed questions in a fixed order, read by a recorded voice. Your answers are matched to set options, and fixed rules work out your route.</p></div><div><b>With your OpenAI key</b><p>You talk or type freely. The AI asks its own follow-up questions, understands answers in your own words and fills in the facts for you.</p></div><p class="kc-same">In both modes the same rules decide your route, deadline and plan. The AI only runs the conversation.${SCKey.has() ? "" : ' <button class="link" type="button" data-open-key>Add a key</button>'}</p></div>`;
  const GUIDED_SUB = "Guided consultation · rules-based, no AI";
  function startGuided() {
    const resume = st.qi >= 0 && !st.consultDone && st.transcript.length;
    begin("guided", GUIDED_SUB); $("back-modes").hidden = false;
    if (matchMedia("(max-width:760px)").matches) scrollTo({ top: Math.max(0, callCard.getBoundingClientRect().top + scrollY - 72) });
    $("dictate").hidden = true;
    if (!resume) bubble("intro", "Guided consultation", `<ul><li>${icon("check")}About ${R.questions.filter(q => !q.when || q.when(st.f)).length} short questions, three minutes</li><li>${icon("check")}Answer by voice, a tap or typing</li><li>${icon("check")}After each answer, a rule check explains what it means for you, based on official sources: BAG, Canton of Zurich, SVA Zürich</li></ul>${keyCompare()}`);
    qi = resume ? st.qi - 1 : -1; nextQuestion();
  }
  // Leave a consultation that isn't finished and pick another mode; answers so far are kept.
  $("back-modes").onclick = () => {
    waiting = false; stopVoice(); renderQuick(null); guidedMicOff();
    if (call) { try { call.stop(); } catch {} call = null; }
    clearInterval(timerId); $("rec").hidden = true; $("back-modes").hidden = true;
    stage.dataset.started = ""; $("call-foot").hidden = true; st.mode = ""; save(); callCard.classList.remove("live"); callCard.style.height = "";
    $("call-sub").textContent = "Choose how you want to talk"; setMode("idle", st.transcript.length ? "Your answers are kept. Continue any way you like" : "Ready when you are");
  };
  // Guided voice: Chrome's speech recognition hears the answer, the same rules read it as if typed.
  // One tab at a time can listen, so only the visible tab listens and quick ends back off.
  var grecog = null, grecogOn = false, gStarted = 0, gQuick = 0, gSettle = 0, gmic = null;
  function guidedListen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR || document.hidden || grecogOn) return;
    if (!gmic && navigator.mediaDevices) navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(s => { if (st.mode !== "guided") { s.getTracks().forEach(t => t.stop()); return; } gmic = s; micMeterOn(s); }).catch(() => {});
    if (!grecog) {
      grecog = new SR(); grecog.lang = "en-US"; grecog.interimResults = true; grecog.continuous = true;
      grecog.onresult = e => {
        if (!waiting) return;
        let all = "", fin = false; for (const r of e.results) { all += r[0].transcript; if (r.isFinal) fin = true; }
        all = all.trim(); if (!all) return;
        caption.textContent = all; label.textContent = "Hearing you…";
        clearTimeout(gSettle);
        gSettle = setTimeout(() => { if (waiting) { caption.textContent = ""; guidedHush(); answerGuided(all.charAt(0).toUpperCase() + all.slice(1)); } }, fin ? 400 : 1500);
      };
      grecog.onend = () => {
        grecogOn = false;
        const quick = performance.now() - gStarted < 1200; gQuick = quick ? gQuick + 1 : 0;
        if (gQuick >= 3) $("type-input").placeholder = "Speech recognition is busy, maybe in another tab. Close it, or type here…";
        if (waiting && st.mode === "guided" && stage.dataset.mode === "listening") setTimeout(guidedListen, quick ? Math.min(3000, 250 * gQuick) : 150);
      };
      grecog.onerror = e => { if (e.error === "not-allowed" || e.error === "service-not-allowed") { grecog = null; $("type-input").placeholder = "Microphone blocked. Allow it in the address bar, or type here…"; } };
    }
    try { grecog.start(); grecogOn = true; gStarted = performance.now(); label.textContent = "Your turn · speak, tap or type"; } catch {}
  }
  function guidedHush() { clearTimeout(gSettle); if (grecog && grecogOn) try { grecog.abort(); } catch {} grecogOn = false; }
  function guidedMicOff() { guidedHush(); gmic?.getTracks().forEach(t => t.stop()); gmic = null; micMeter = null; }
  document.addEventListener("visibilitychange", () => { if (document.hidden) guidedHush(); else if (waiting && st.mode === "guided" && stage.dataset.mode === "listening") { gQuick = 0; guidedListen(); } });

  // Dictation with the browser's own speech recognition (Chrome), for the guided mode.
  let recog = null;
  $("dictate").onclick = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    if (recog) { recog.stop(); return; }
    recog = new SR(); recog.lang = "en-US"; recog.interimResults = true;
    $("dictate").setAttribute("aria-pressed", "true");
    recog.onresult = e => { let t = ""; for (const r of e.results) t += r[0].transcript; $("type-input").value = t; caption.textContent = t; };
    recog.onend = () => { $("dictate").setAttribute("aria-pressed", "false"); recog = null; caption.textContent = ""; };
    recog.onerror = () => { $("type-input").placeholder = "Dictation unavailable. Type instead."; };
    recog.start();
  };

  /* chat with AI (Responses API, the visitor's key) */
  let chatBusy = false;
  async function aiTurn(userText) {
    if (chatBusy) return; chatBusy = true;
    if (userText) say("me", userText);
    setMode("thinking", "Adviser is thinking…");
    const typing = bubble("adv", "Adviser", '<span class="typing"><i></i><i></i><i></i></span>');
    try {
      const history = st.transcript.filter(([k]) => k === "adv" || k === "me").slice(-24).map(([k, , t]) => ({ role: k === "me" ? "user" : "assistant", content: t }));
      const input = history.length ? history : [{ role: "user", content: "Please start the consultation." }];
      const turn = await SCAI.json({ instructions: R.instructions(st.f, today()), input, schema: R.turnSchema, name: "adviser_turn" });
      typing.remove();
      const before = R.route(st.f).id, keys = [];
      for (const u of turn.updates || []) { const k = R.applyField(st.f, u.field, u.value); if (k) keys.push(...k); }
      say("adv", turn.reply); setMode("listening", "Your turn");
      if (keys.length) changed(keys, st.consultDone ? before : null); else renderFacts();
      if (turn.done && R.complete(st.f)) finish(turn.reply);
    } catch (e) {
      typing.remove(); setMode("idle", "Something went wrong");
      bubble("adv", "Adviser", esc(e.message) + ' <button class="link" data-retry>Try again</button>');
    } finally { chatBusy = false; }
  }
  tr.addEventListener("click", e => { if (e.target.closest("[data-retry]")) { e.target.closest(".msg").remove(); aiTurn(); } });
  function startChat() {
    if (!needKey(startChat)) return;
    begin("chat", "Chat with AI · your key");
    renderQuick(null); aiTurn();
  }

  /* live voice (Realtime API over WebRTC, the visitor's key) */
  let call = null, mic = null, pendingTool = false, finishing = false, opened = false;
  async function startVoice() {
    if (!needKey(startVoice)) return;
    begin("voice", "Voice call with AI · your key");
    setMode("thinking", "Connecting…"); renderQuick(null);
    $("end-call").hidden = false; opened = false;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      micMeterOn(mic);
      call = await SCAI.voice({
        instructions: R.instructions(st.f, today()) + "\nThis is a voice call: keep each turn short. Greet the student and ask the first question.",
        tools: [R.recordTool, R.finishTool], mic,
        onTrack: s => { const a = $("remote-audio"); a.srcObject = s; a.muted = !voiceOn; meterOn(an => actx.createMediaStreamSource(s).connect(an)); },
        onEvent: voiceEvent,
        onOpen: () => { setMode("speaking", "Connected"); $("mute").hidden = false; opened = true; call?.send({ type: "response.create" }); },
        onClose: () => { if (call) endVoice("Call ended"); }
      });
      if (opened) call.send({ type: "response.create" });
      call.pc.onconnectionstatechange = () => { if (["failed", "disconnected"].includes(call?.pc.connectionState)) endVoice("Call disconnected"); };
    } catch (e) {
      endVoice(e.name === "NotAllowedError" ? "Microphone access wasn’t granted." : e.message, true);
    }
  }
  let live = null;
  function liveBubble(kind, delta, done) {
    if (!live || live.kind !== kind) live = { kind, el: bubble(kind, kind === "me" ? meName() : "Adviser", ""), text: "" };
    live.text = done ? delta : live.text + delta;
    live.el.innerHTML = `<small>${esc(kind === "me" ? meName() : "Adviser")}</small>${esc(live.text)}`;
    tr.scrollTop = tr.scrollHeight;
    if (done) { st.transcript.push([kind, kind === "me" ? meName() : "Adviser", live.text]); live = null; save(); }
  }
  function voiceEvent(m) {
    if (m.type === "input_audio_buffer.speech_started") setMode("listening", "Hearing you…");
    if (m.type === "input_audio_buffer.speech_stopped") setMode("thinking", "Adviser is thinking…");
    if (m.type === "response.created") setMode("speaking", "Adviser speaking");
    if (m.type === "response.output_audio_transcript.delta") liveBubble("adv", m.delta);
    if (m.type === "response.output_audio_transcript.done") liveBubble("adv", m.transcript || "", true);
    if (m.type === "conversation.item.input_audio_transcription.completed" && m.transcript) { if (live && live.kind === "adv") liveBubble("adv", live.text, true); bubble("me", meName(), esc(m.transcript)); st.transcript.push(["me", meName(), m.transcript]); save(); }
    if (m.type === "response.function_call_arguments.done") {
      let out = "ok";
      if (m.name === "record_fact") {
        try { const a = JSON.parse(m.arguments); const before = R.route(st.f).id; const k = R.applyField(st.f, a.field, a.value); if (!k) throw 0; changed(k, st.consultDone ? before : null); out = "Recorded on screen."; }
        catch { out = "Could not record that value."; }
      }
      if (m.name === "finish_consultation") { finishing = true; out = R.complete(st.f) ? "The plan is on screen now. Summarise briefly." : "Some facts are still missing: ask for them first."; if (R.complete(st.f)) finish(null, true); }
      call?.send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: m.call_id, output: out } });
      pendingTool = true;
    }
    if (m.type === "response.done") {
      if (pendingTool) { pendingTool = false; call?.send({ type: "response.create" }); }
      else setMode("listening", finishing ? "Ask anything, or end the call" : "Your turn");
    }
    if (m.type === "error") bubble("adv", "Adviser", esc(m.error?.message || "Call error"));
  }
  function endVoice(reason, failed) {
    if (live) liveBubble(live.kind, live.text, true);
    try { call?.stop(); } catch {} call = null;
    mic?.getTracks().forEach(t => t.stop()); mic = null; micMeter = null;
    $("end-call").hidden = true; $("mute").hidden = true; clearInterval(timerId);
    setMode("idle", reason || "Call ended");
    if (failed) { bubble("adv", "Adviser", esc(reason) + " You can continue by chat or with guided questions."); stage.dataset.started = ""; $("call-foot").hidden = true; $("rec").hidden = true; st.mode = ""; save(); callCard.classList.remove("live"); callCard.style.height = ""; }
    else if (!st.consultDone && R.complete(st.f)) finish();
    else if (!st.consultDone) { st.mode = "chat"; save(); $("call-sub").textContent = "Continue by chat · your key"; bubble("adv", "Adviser", "Call ended. You can continue here by text, or click a fact on the right to fill it in."); }
  }
  $("end-call").onclick = () => endVoice("Call ended");
  $("mute").onclick = () => { const t = mic?.getAudioTracks()[0]; if (!t) return; t.enabled = !t.enabled; $("mute").textContent = t.enabled ? "Mute" : "Unmute"; $("mute").setAttribute("aria-pressed", !t.enabled); };

  $("type-form").onsubmit = e => {
    e.preventDefault();
    const v = $("type-input").value.trim(); if (!v) return;
    $("type-input").value = "";
    if (st.mode === "guided" && !st.consultDone) return answerGuided(v);
    if (st.mode === "voice" && call) { call.send({ type: "conversation.item.create", item: { type: "message", role: "user", content: [{ type: "input_text", text: v }] } }); call.send({ type: "response.create" }); say("me", v); return; }
    if (SCKey.has()) return aiTurn(v);
    if (st.consultDone) { say("me", v); const a = R.offline(v, st.f, st); renderQuick(null); setMode("thinking", "Adviser is writing…"); typing(650).then(() => { say("adv", a.reply.replace(/<[^>]+>/g, "")); setMode("idle", "Consultation complete"); followUps(v); }); return; }
    say("me", v); bubble("adv", "Adviser", "Add your OpenAI key in Settings to chat freely, or use the guided questions.");
  };
  $("finish").onclick = () => finish();

  // Builds the plan once enough is known. With AI, its last reply is the summary; otherwise the rules write it.
  function finish(aiSummary, keepCall) {
    if (st.consultDone) return;
    if (!R.complete(st.f)) { bubble("adv", "Adviser", "A few facts are still missing. Click them on the right to fill them in."); return; }
    st.consultDone = true; waiting = false; renderQuick(null); guidedMicOff();
    const p = R.plan(st.f, today()), r = p.route;
    if (!aiSummary && !keepCall) {
      const extra = p.items.filter(i => i.id !== "health").map(i => i.kicker.split(" · ")[0].toLowerCase());
      const first = (st.f.name || "").split(" ")[0], more = [...new Set(extra)].slice(0, 3);
      const list = more.length > 1 ? more.slice(0, -1).join(", ") + " and " + more[more.length - 1] : more[0];
      const text = `Here’s what that means for you${first ? ", " + first : ""}. ${r.title}${r.deadline && r.kind !== "none" ? ", by " + R.fmt(r.deadline) : ""}. ${list ? "I’ve also prepared " + list + "." : ""} Everything is in your plan.`;
      say("adv sum", text); if (st.mode === "guided") speak(text, "done");
    }
    if (!keepCall) { $("call-sub").textContent = "Consultation complete"; clearInterval(timerId); $("rec").hidden = true; $("back-modes").hidden = true; setMode("idle", "Consultation complete"); $("type-input").placeholder = "Ask a follow-up question…"; }
    $("finish").hidden = true;
    planButton(); renderChrome(); renderPreview(); save(); followUps();
  }
  // After the plan, without a key: questions the rules can answer, one tap each.
  const FOLLOW = ["When is my deadline?", "Is skiing covered?", "What does basic insurance cost?", "Do I need liability insurance?", "How long does SVA take to decide?", "Which documents do I need?"];
  let asked = [];
  function followUps(last) {
    if (SCKey.has() || !st.consultDone) return;
    if (last) asked.push(last);
    const left = FOLLOW.filter(x => !asked.includes(x)).slice(0, 4);
    $("quick").innerHTML = left.map(c => `<button class="chip ask" type="button">${esc(c)}</button>`).join("");
    $("quick").querySelectorAll(".chip").forEach(b => b.onclick = () => { $("type-input").value = b.textContent; $("type-form").requestSubmit(); });
  }

  $("mode-guided").onclick = startGuided;
  $("mode-chat").onclick = startChat;
  $("mode-voice").onclick = startVoice;
  $("use-example").onclick = async () => {
    st = { ...fresh(), f: R.exampleFacts(today()), mode: "example" };
    st.p = { dob: st.f.dob, email: st.f.email, address: st.f.address, homeAddress: st.f.homeAddress };
    begin("example", "Example student · no AI");
    st.transcript = [["adv", "Adviser", "This is a fictional example student, Sofia García from Valencia, on a two-year master's at UZH. She has an EHIC and works 10 hours a week in a café, so she needs Swiss cover: a student package or basic insurance. Her answers are filled in on the right; click any fact to change it."]];
    renderTranscript(); renderFacts(R.facts.map(x => x.key));
    finish();
  };
  $("add-key").onclick = () => openSettings();
  tr.addEventListener("click", e => { if (e.target.closest("[data-open-key]")) openSettings(); });

  /* ---------- plan ---------- */
  function ics() {
    const r = R.route(st.f); if (!r.deadline) return;
    const d = s => s.replace(/-/g, "");
    const ev = (uid, date, title, desc) => `BEGIN:VEVENT\r\nUID:${uid}@studentcover\r\nDTSTAMP:${d(realToday)}T090000Z\r\nDTSTART;VALUE=DATE:${d(date)}\r\nSUMMARY:${title}\r\nDESCRIPTION:${desc}\r\nBEGIN:VALARM\r\nTRIGGER:-P1D\r\nACTION:DISPLAY\r\nDESCRIPTION:${title}\r\nEND:VALARM\r\nEND:VEVENT\r\n`;
    const body = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//StudentCover//EN\r\n" +
      ev("reminder", R.addDays(r.deadline, -14), "Reminder: health insurance due in two weeks", "StudentCover: " + r.short) +
      ev("deadline", r.deadline, "Deadline: health insurance", "Three months after arrival. " + r.short) + "END:VCALENDAR\r\n";
    download(new Blob([body], { type: "text/calendar" }), "StudentCover-deadlines.ics");
  }
  function download(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  function renderPlan() {
    $("plan-empty").hidden = st.consultDone; $("plan-body").hidden = !st.consultDone;
    if (!st.consultDone) return;
    const p = R.plan(st.f, today()), r = p.route;
    $("plan-title").textContent = "Your plan for " + (st.f.place === "other" ? "Switzerland" : "Zurich");
    $("plan-lede").textContent = p.heading + " StudentCover has prepared each one, so you only check it and act.";
    const hr = $("hero-route");
    hr.className = "hero-route " + (r.kind === "check" ? "warn" : r.kind === "none" ? "info" : "");
    hr.innerHTML = `<span>Health insurance route</span><b>${esc(r.short)}</b><small>${r.kind === "exemption" ? esc(r.authShort) + " decides" : r.kind === "swiss" ? "Choose any approved insurer" : r.kind === "check" ? "Then the adviser picks the route" : "Keep your current cover"}</small>`;
    const docsReady = R.docsNeeded(st.f).filter(d => d.required && st.docs[d.id]).length, docsReq = R.docsNeeded(st.f).filter(d => d.required).length;
    $("plan-grid").innerHTML = p.items.map((it, i) => {
      const cls = it.id === "health" ? "primary-card" : it.id === "liability" ? "wide" : "";
      let status = it.status;
      if (it.id === "health" && st.sent) status = st.decision ? "Approved" : "Submitted";
      if (it.id === "health" && st.basic && !st.sent) status = st.basic.pkg ? "Package applied" : "Applied";
      if (it.id === "liability" && st.liab) status = "Application sent";
      const pill = /Ready|Sent|sent|Approved|Tracked|Submitted|Applied/.test(status) ? "ok" : /warn/.test(it.tone) ? "warn" : "blue";
      let extra = "";
      if (it.id === "health" && r.kind === "exemption" && !st.sent) extra = `<div class="offers"><div class="offer"><b>Answers prepared from your consultation</b><span>✓</span><small>Name, stay, insurance, employment, route</small></div><div class="offer" style="background:${docsReady < docsReq ? "#fff8ea" : "var(--sage)"}"><b>${docsReady} of ${docsReq} documents ready</b><span>${docsReady < docsReq ? "!" : "✓"}</span><small>${esc(R.docsNeeded(st.f).filter(d => d.required).map(d => d.label.split(":")[0]).join(", "))}</small></div></div>`;
      if (it.id === "health" && st.basic && !st.basic.pkg) extra = `<div class="offers"><div class="offer"><b>${esc(st.basic.insurer)} · ${esc(st.basic.product)}</b><span>CHF ${st.basic.monthly.toFixed(2)} / month</span><small>Application received · reference ${esc(st.basic.ref)}</small></div></div>`;
      if (it.id === "liability") {
        const L = R.liabilityOffers(st.f);
        extra = st.liab ? `<div class="offers"><div class="offer"><b>${esc(st.liab.insurer)} · ${esc(st.liab.product)}</b><span>CHF ${st.liab.monthly.toFixed(2)} / month</span><small>Application received · reference ${esc(st.liab.ref)} · policy to follow</small></div></div>`
          : `<div class="offers">${L.offers.filter(o => o.fits).slice(0, 2).map(o => `<div class="offer"><b>${esc(o.insurer)} · ${esc(o.product)}</b><span>CHF ${o.monthly.toFixed(2)} / month</span><small>${esc(o.tag || "Covers tenant damage")}</small></div>`).join("")}</div>`;
      }
      let cta = "";
      if (it.act === "request") cta = `<button class="primary" data-act="request">${st.sent ? "Open application" : it.cta}</button>`;
      if (it.act === "basic") cta = st.basic ? `<button class="secondary" data-act="inbox">Open your case</button>` : `<button class="primary" data-act="basic">${it.cta}</button>`;
      if (it.act === "consult") cta = `<button class="primary" data-act="consult">${it.cta}</button>`;
      if (it.act === "ics") cta = `<button class="secondary" data-act="ics">${icon("calendar")}${it.cta}</button>`;
      if (it.act === "liab" && !st.liab) cta = `<button class="secondary" data-act="liab">${it.cta}</button>`;
      return `<article class="card pc ${cls} ${it.tone}" style="animation-delay:${i * 60}ms"><div class="pc-top"><span class="ic">${icon(it.icon)}</span><span class="pill ${pill}">${esc(status)}</span></div><small class="k">${esc(it.kicker)}</small><h3>${esc(it.title)}</h3><p>${esc(it.body)}</p>${extra}<div class="foot">${it.due && !st.sent && !st.basic ? `<span class="due">${esc(it.due)}</span>` : "<span></span>"}${cta}</div></article>`;
    }).join("");
    $("plan-grid").querySelectorAll("[data-act]").forEach(b => b.onclick = () => {
      const a = b.dataset.act;
      if (a === "request") go(st.sent ? "case" : "request");
      if (a === "basic") openCompare("basic");
      if (a === "liab") openCompare("liab");
      if (a === "ics") ics();
      if (a === "consult") go("consult");
      if (a === "inbox") go("case");
    });
  }

  /* ---------- requests ---------- */
  const NEED = { dob: ["Date of birth", "date"], email: ["Email", "email"], address: ["Swiss address", "text"], homeAddress: ["Home-country address", "text"] };
  const srcTag = { call: "<em>From your consultation</em>", you: '<em class="you">You do this</em>' };
  function renderRequest() {
    const r = R.route(st.f), exemption = st.consultDone && r.kind === "exemption";
    $("req-empty").hidden = exemption || (st.consultDone && (r.kind === "swiss" || st.liab || st.basic));
    $("req-body").hidden = !exemption;
    if (!st.consultDone) { $("req-empty-text").textContent = "Finish the consultation first. StudentCover then prepares what your route needs."; $("req-empty-cta").hidden = false; }
    else if (r.kind === "none" || r.kind === "check") { $("req-empty-text").textContent = r.kind === "check" ? "First find out whether your home insurance is statutory or private, then tell the adviser." : "Your route needs no application. Your plan lists what to check."; $("req-empty-cta").hidden = r.kind !== "check"; }
    renderOtherRequests();
    if (!exemption) return;
    const sva = r.authority === "SVA Zürich";
    $("auth-chip").textContent = sva ? "SVA" : "KT";
    $("form-title").textContent = sva ? "Your SVA form, prepared" : "Your exemption application, prepared";
    $("form-sub").textContent = (sva ? "SVA Zürich" : "Your canton") + " · " + r.short;
    const form = R.exemptionForm(st.f, st.p);
    $("form-groups").innerHTML = form.steps.filter(g => g.rows).map(g => `<div class="fg"><h4>Step ${g.n} · ${esc(g.title)}</h4>${g.rows.map(([k, v, src]) => {
      if (src.startsWith("need:")) {
        const key = src.slice(5), [, type] = NEED[key];
        return `<div class="fr need"><span>${esc(k)}</span><input data-need="${key}" type="${type}" value="${esc(st.p[key] || "")}" placeholder="Add once, reused everywhere"><div class="fr-tail">${st.p[key] ? '<em class="prof">Added by you</em>' : '<em class="need">Add this</em>'}</div></div>`;
      }
      return `<div class="fr"><span>${esc(k)}</span><b>${esc(v)}</b><div class="fr-tail">${srcTag[src] || ""}</div></div>`;
    }).join("")}</div>`).join("") + `<div class="fg"><h4>Step 4 · Attachments</h4><p class="fg-note">The documents on the right go with your application.</p></div>`;
    $("form-groups").querySelectorAll("[data-need]").forEach(inp => inp.onchange = () => { st.p[inp.dataset.need] = inp.value.trim(); save(); renderRequest(); });
    const need = R.docsNeeded(st.f);
    $("req-docs").innerHTML = need.map(d => {
      const have = st.docs[d.id];
      if (!have && !d.required) return `<li class="doc optional"><span class="ic">${icon("doc")}</span><div><b>${esc(d.label)}</b><small>${esc(d.note || "Optional")}</small></div><button class="ghost sm" data-up="${d.id}">Add</button></li>`;
      return `<li class="doc ${have ? "" : "missing"}"><span class="ic">${icon(have ? "check" : "alert")}</span><div><b>${esc(d.label)}</b><small>${have ? esc(have) : "Required · missing"}</small></div>${have ? '<span class="pill ok">Ready</span>' : `<button class="primary sm" data-up="${d.id}">${icon("upload")}Upload</button>`}</li>`;
    }).join("");
    $("req-docs").querySelectorAll("[data-up]").forEach(b => b.onclick = () => openUpload(b.dataset.up));
    const missingP = Object.keys(NEED).filter(k => !st.p[k]);
    const checks = [["All answers prepared", missingP.length === 0, missingP.length ? missingP.length + " to add" : ""], ...need.filter(d => d.required).map(d => [d.label.split(":")[0] + " ready", Boolean(st.docs[d.id])])];
    const ok = checks.filter(c => c[1]).length;
    $("readiness").innerHTML = `<div class="meter"><span>Readiness check</span><span>${ok} of ${checks.length}</span></div>` + checks.map(([t, v, note]) => `<div class="row ${v ? "" : "no"}"><i>${v ? "✓" : "!"}</i>${esc(t)}${note ? " · " + esc(note) : ""}</div>`).join("");
    $("btn-send").disabled = ok < checks.length || st.sent;
    $("btn-done").disabled = !st.opened || st.sent;
    $("btn-done").innerHTML = icon("check") + (st.sent ? "Submitted to " + esc(r.authShort) : "I’ve submitted it");
    const done = [missingP.length === 0, need.filter(d => d.required).every(d => st.docs[d.id]), st.sent, st.decision];
    let nowSet = false;
    document.querySelectorAll("#stepper li").forEach((li, i) => { li.className = done[i] ? "done" : !nowSet ? (nowSet = true, "now") : ""; });
  }
  function renderOtherRequests() {
    const r = R.route(st.f), out = [];
    if (st.consultDone && r.kind === "swiss") out.push(st.basic
      ? reqCard("ins", st.basic.short, "Basic insurance · " + st.basic.insurer, `${st.basic.product} · CHF ${st.basic.monthly.toFixed(2)} a month · reference ${st.basic.ref}`, '<span class="pill ok">Applied</span>')
      : reqCard("blue", "KVG", "Choose your Swiss basic insurance", "Every insurer gives the same legal benefits; prices and models differ. Due " + R.fmt(r.deadline) + ".", '<button class="primary" data-cmp="basic">Compare offers</button>'));
    if (st.consultDone && st.f.liability && st.f.liability !== "own") out.push(st.liab
      ? reqCard("ins", st.liab.short, "Liability and household · " + st.liab.insurer, `${st.liab.product} · reference ${st.liab.ref}`, '<span class="pill ok">Application sent</span>')
      : reqCard("ins", "LH", "Liability and household", "Optional, recommended for a rented home. Four partner insurers compared.", '<button class="secondary" data-cmp="liab">Compare offers</button>'));
    $("req-other").innerHTML = out.join("");
    $("req-other").querySelectorAll("[data-cmp]").forEach(b => b.onclick = () => openCompare(b.dataset.cmp));
  }
  const reqCard = (chip, txt, title, sub, action) => `<div class="card req-card"><span class="logo-chip ${chip}">${esc(txt)}</span><div><h3>${esc(title)}</h3><p>${esc(sub)}</p></div>${action}</div>`;
  document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => b.closest("dialog").close());

  // uploads: the file stays in the tab; only its name is stored.
  let uploadFor = "";
  function openUpload(id) {
    uploadFor = id;
    const d = R.docsNeeded(st.f).find(x => x.id === id) || { label: "document" };
    $("up-title").textContent = "Add " + d.label.split(":")[0].toLowerCase();
    const sample = { ehic: "EHIC_front_back.pdf", enrol: (st.f.uni || "University") + "_Enrolment_Confirmation.pdf", formA: "Form_A_signed_by_insurer.pdf", policy: "Policy_conditions.pdf", pkgpolicy: "Student_package_policy_confirmation.pdf", contract: "Employment_contract.pdf", home: "Proof_of_residence_home_country.pdf", permit: "Residence_permit.pdf" }[id] || "Document.pdf";
    $("up-list").innerHTML = `<button class="up-item" id="up-pick"><span class="ic">${icon("doc")}</span><div><b>${esc(sample.replace(/ /g, "_"))}</b><small>Use a sample file for the demo</small></div><span class="pill blue">Use</span></button>`;
    $("up-pick").onclick = () => attach(sample.replace(/ /g, "_"));
    $("up-file").value = "";
    $("dlg-upload").showModal();
  }
  $("up-file").onchange = e => { const f = e.target.files[0]; if (f) { files[uploadFor] = f; attach(f.name); } };
  function attach(name) { $("dlg-upload").close(); st.docs[uploadFor] = name; save(); renderRequest(); }

  const shareView = (sent, kept, who) => `<div class="share-col"><h4>${esc(who)} receives</h4><ul>${sent.map(t => `<li><i>✓</i>${t}</li>`).join("")}</ul></div><div class="share-col kept"><h4>Stays with you</h4><ul>${kept.map(t => `<li><i>–</i>${t}</li>`).join("")}</ul></div>`;
  $("btn-sheet").onclick = () => showPdf(sheetPdf(), "Pre-flight sheet", "Your answers in the order of the official form");
  function sheetPdf() {
    const form = R.exemptionForm(st.f, st.p);
    const docs = R.docsNeeded(st.f).filter(d => st.docs[d.id]).map(d => st.docs[d.id]);
    return SCPdf.sheet({ sva: form, docs, date: R.fmt(today()) });
  }
  function showPdf(blob, title, sub) { $("pdf-title").textContent = title; $("pdf-sub").textContent = sub; $("pdf-frame").src = URL.createObjectURL(blob); $("dlg-pdf").showModal(); }
  $("btn-send").onclick = () => {
    const r = R.route(st.f);
    const sent = ["Your answers on this page", ...R.docsNeeded(st.f).filter(d => st.docs[d.id]).map(d => esc(d.label))];
    const kept = ["Your trips and travel cover", "Your liability insurance", "Offers you compare", st.f.housing ? "Your flat and flatmates" : ""].filter(Boolean);
    $("send-title").textContent = "Before you open " + r.authShort + "’s form";
    $("send-share").innerHTML = shareView(sent, kept, r.authShort);
    $("send-consent").checked = false; $("send-ok").disabled = true;
    $("dlg-send").showModal();
  };
  $("send-consent").onchange = e => { $("send-ok").disabled = !e.target.checked; };
  $("send-ok").onclick = () => { $("dlg-send").close(); window.open(R.exemptionForm(st.f, st.p).url, "_blank", "noopener"); st.opened = true; save(); renderRequest(); };
  $("btn-done").onclick = () => $("dlg-done").showModal();
  $("done-ok").onclick = () => {
    $("dlg-done").close();
    const r = R.route(st.f);
    Object.assign(st, { sent: true, sentAt: today(), routeAtSubmit: r.id, ref: "KVG-" + today().slice(0, 4) + "-" + String(Math.floor(10000 + Math.random() * 89999)) });
    save(); renderRequest(); go("case");
    if (r.authority === "SVA Zürich") setTimeout(() => {
      st.received = true; addMail({ ...R.receipt(st.f, st.ref, today()), sm: "SVA confirmed your application · forwarded from your email" });
      renderCase(); renderChrome();
      toast("SVA", "SVA Zürich confirmed receipt", "Forwarded from your email · reference " + st.ref + ". Nothing for you to do.", () => openLetter("receipt"));
    }, 3500);
    else { st.received = true; save(); renderCase(); }
  };

  /* ---------- comparisons (simulated partner channel) ---------- */
  const chf = n => "CHF " + n.toFixed(2);
  let cmpType = "liab";
  function openCompare(type) { cmpType = type; const rec = type === "basic" ? st.basic : st.liab; renderCompare(rec ? "done" : "list", rec?.id); $("dlg-compare").showModal(); }
  const cmpSteps = n => `<ol class="cmp-steps">${["Compare", "Share and agree", "Sent"].map((t, i) => `<li class="${i < n ? "done" : i === n ? "now" : ""}"><i>${i < n ? "✓" : i + 1}</i>${t}</li>`).join("")}</ol>`;
  const brandLogo = x => `<span class="cmp-logo" data-brand="${esc(x.short)}">${esc(x.short)}</span>`;
  function renderCompare(stage, id) {
    const basic = cmpType === "basic", L = basic ? R.basicOffers(st.f) : R.liabilityOffers(st.f), o = L.offers.find(x => x.id === id), body = $("cmp-body");
    const anyPkg = basic && L.offers.some(x => x.pkg), what = basic ? (anyPkg ? "Swiss health cover" : "Swiss basic health insurance") : "Liability and household";
    if (stage === "list") {
      $("cmp-title").textContent = what; $("cmp-sub").textContent = (anyPkg ? "Two student packages and four basic insurers" : "Four partner insurers") + " · compared for what you told your adviser";
      const order = [...L.offers].sort((a, b) => (b.fits - a.fits) || a.monthly - b.monthly), best = order.find(x => x.fits)?.id;
      body.innerHTML = `${cmpSteps(0)}<div class="cmp-needs">${L.needs.map(n => `<span>${icon("check")}${esc(n)}</span>`).join("")}</div>
        <div class="cmp-list">${order.map((x, i) => `<div class="cmp-row ${x.fits ? "" : "nofit"} ${x.id === best ? "best" : ""}" style="animation-delay:${i * 70}ms">${x.id === best ? '<span class="ribbon">Best match for you</span>' : ""}${brandLogo(x)}
          <div class="cmp-name"><b>${esc(x.insurer)}</b><small>${esc(x.product)}</small>${x.tag ? `<em class="${x.fits ? "" : "bad"}">${esc(x.tag)}</em>` : ""}</div>
          <ul class="cmp-cover">${x.cover.map(([t, v]) => `<li class="${v === false ? "no" : ""}"><i>${v === false ? "✕" : v ? "✓" : "·"}</i>${esc(t)}</li>`).join("")}</ul>
          <div class="cmp-price"><b>${chf(x.monthly)}</b><small>per month · CHF ${Math.round(x.monthly * 12).toLocaleString("de-CH")} a year</small></div>
          <button class="${x.fits ? "primary" : "ghost"} sm" data-pick="${x.id}">Choose</button></div>`).join("")}</div>
        <p class="cmp-fine">Ordered by fit, then price. Insurers, premiums and the partner channel are fictional in this prototype.${basic ? ' Real premiums: <a href="https://www.priminfo.admin.ch" target="_blank" rel="noopener">priminfo.admin.ch ↗</a>' : ""} StudentCover would earn a commission; it never changes the order.</p>`;
      body.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => renderCompare("consent", b.dataset.pick));
    } else if (stage === "consent") {
      $("cmp-title").textContent = "Apply with " + o.insurer;
      $("cmp-sub").textContent = `${o.product} · ${chf(o.monthly)} per month · through StudentCover’s partner channel (simulated)`;
      const f = st.f, sent = [["Name", f.name], ["Date of birth", st.p.dob ? R.fmt(st.p.dob) : "you add it in the insurer’s form"], ["Address", st.p.address || (f.town || "Zurich")], ["Start date", basic ? R.fmt(f.arrival) : R.fmt(today())]];
      if (!basic) sent.push(["Living situation", (f.housing || "") + (f.flatmates ? ", " + f.flatmates + " flatmates" : "")]);
      const kept = basic ? ["Your travel plans", "Your flat", "Your documents"] : ["Health insurance", "Residence permit", "Paid work", "Trips", "Your documents"];
      body.innerHTML = `${cmpSteps(1)}${o.fits ? "" : `<p class="cmp-warn">${icon("alert")}This offer doesn’t cover damage to your rented home.</p>`}
        <div class="share">${shareView(sent.map(([k, v]) => `${esc(k)}: <b>${esc(v)}</b>`), kept, o.insurer)}</div>
        <label class="consent"><input type="checkbox" id="cmp-consent"><span>I agree that StudentCover sends these details to ${esc(o.insurer)} to apply for this policy.</span></label>
        <footer id="cmp-foot"><button class="ghost" id="cmp-back">Back to offers</button><button class="primary" id="cmp-send" disabled>Send application</button></footer>`;
      $("cmp-consent").onchange = e => { $("cmp-send").disabled = !e.target.checked; };
      $("cmp-back").onclick = () => renderCompare("list");
      $("cmp-send").onclick = () => {
        $("cmp-consent").disabled = true;
        const prog = ["Checking your answers", "Sending only the " + sent.length + " fields you agreed to", o.insurer + " confirms receipt"];
        $("cmp-foot").outerHTML = `<div class="cmp-progress">${prog.map(t => `<div><i></i>${esc(t)}</div>`).join("")}</div>`;
        body.querySelectorAll(".cmp-progress div").forEach((r, i) => { setTimeout(() => r.classList.add("run"), i * 520); setTimeout(() => r.classList.add("ok"), i * 520 + 460); });
        setTimeout(() => {
          const rec = { id: o.id, insurer: o.insurer, short: o.short, product: o.product, monthly: o.monthly, pkg: !!o.pkg, ref: o.short + "-" + today().slice(0, 4) + "-" + String(Math.floor(10000 + Math.random() * 89999)), date: today() };
          if (basic) st.basic = rec; else st.liab = rec;
          // A student package needs its own exemption: the route switches to the package route and the plan shows the SVA step.
          if (o.pkg) { st.f.cover = "package"; st.f.insurer = o.insurer; }
          addMail({ id: (basic ? "basic-" : "liab-") + rec.id, from: o.short, subject: `Application received · ${o.product}`, sm: `${o.insurer} · via the partner channel · reference ${rec.ref}`, date: today(),
            en: [`${o.insurer} received your application.`, `Reference ${rec.ref}. Your policy documents follow by email, usually within two working days.`, o.pkg ? `Next: once the policy arrives, apply to ${R.route(st.f).authShort} for the exemption with the policy confirmation. Your plan shows that step.` : basic ? `Cover starts on ${R.fmt(st.f.arrival)}, the day you arrived, because you applied within three months.` : "You are covered once the insurer confirms your policy, not before.", "This insurer is fictional; nothing was sent anywhere."] });
          save(); renderCompare("done", o.id); renderPlan(); renderRequest(); renderChrome();
          toast(o.short, "Application received by " + o.insurer, "Reference " + rec.ref + ". Your policy follows by email.", () => go("case"));
        }, prog.length * 520 + 350);
      };
    } else {
      const rec = basic ? st.basic : st.liab;
      $("cmp-title").textContent = "Application sent"; $("cmp-sub").textContent = o.insurer + " · " + o.product;
      body.innerHTML = `${cmpSteps(3)}<div class="cmp-done"><span class="ok-ic">${icon("check")}</span><h3>${esc(o.insurer)} received your application</h3>
        <p class="muted">${o.pkg ? "Next, once the policy arrives: apply to " + esc(R.route(st.f).authShort) + " for the exemption. Your plan now shows that step." : basic ? "Cover is backdated to " + esc(R.fmt(st.f.arrival)) + ", the day you arrived, because you applied within three months." : "You are covered once " + esc(o.insurer) + " confirms your policy, not before."}</p></div>
        <div class="receipt">
          <div class="rc-head">${brandLogo(o)}<div><b>${esc(o.insurer)} · ${esc(o.product)}</b><small>via StudentCover’s partner channel (simulated)</small></div><span class="pill ok">Received</span></div>
          <dl><div><dt>Reference</dt><dd>${esc(rec.ref)}</dd></div><div><dt>Premium</dt><dd>${chf(o.monthly)} / month</dd></div><div><dt>Start</dt><dd>${esc(basic ? R.fmt(st.f.arrival) : R.fmt(rec.date))}</dd></div><div><dt>Sent</dt><dd>${esc(R.fmt(rec.date))}</dd></div></dl>
          <ol class="rc-next"><li class="done"><i>✓</i><b>Application received</b><small>${esc(R.fmt(rec.date))}</small></li><li><i>2</i><b>Policy documents by email</b><small>Usually within two working days</small></li><li><i>3</i><b>${o.pkg ? "Apply for the exemption" : basic ? "Show your policy to SVA if asked" : "You are covered"}</b><small>${o.pkg ? "With the policy confirmation, in your plan" : basic ? "Your Swiss cover meets the obligation" : "From the start date on your policy"}</small></li></ol>
        </div>
        <footer class="cmp-done-foot"><button class="ghost" data-inbox>Open inbox</button><button class="primary" data-close-cmp>Back to your plan</button></footer>`;
      body.querySelector("[data-close-cmp]").onclick = () => $("dlg-compare").close();
      body.querySelector("[data-inbox]").onclick = () => { $("dlg-compare").close(); $("toast").hidden = true; go("case"); };
    }
  }

  /* ---------- inbox ---------- */
  function addMail(m) { if (!st.inbox.some(x => x.id === m.id)) { st.inbox.unshift({ ...m, unread: true }); if (st.view !== "case") st.unread++; } save(); }
  function renderCase() {
    const r = R.route(st.f), f = st.f;
    const basicCase = r.kind === "swiss" || (st.basic && !st.basic.pkg && !st.sent);
    $("case-chip").textContent = basicCase ? (st.basic?.short || "KVG") : r.authority === "SVA Zürich" ? "SVA" : "KT";
    $("case-chip").className = "logo-chip" + (basicCase ? " ins" : "");
    $("case-title").textContent = basicCase ? "Swiss basic health insurance" : r.kind === "exemption" ? "Exemption from compulsory health insurance" : "Your health insurance";
    $("case-ref").textContent = st.ref ? r.authShort + " · Reference " + st.ref : basicCase && st.basic ? st.basic.insurer + " · Reference " + st.basic.ref : st.consultDone ? r.short : "Finish the consultation to start your case";
    const status = st.decision ? ["Approved", "ok"] : st.received ? ["Under review", "blue"] : st.sent ? ["Submitted", "blue"] : st.basic ? ["Applied", "ok"] : ["Draft", ""];
    $("case-pill").textContent = status[0]; $("case-pill").className = "pill " + status[1];
    let items = [];
    if (!st.consultDone) items = [["next", "Consultation", "Talk to the adviser or answer the guided questions", ""]];
    else if (basicCase) items = [
      ["done", "Route chosen", r.short, ""],
      [st.basic ? "done" : "now", "Insurer chosen", st.basic ? st.basic.insurer + " · " + st.basic.product : "Compare offers in your plan", st.basic ? R.fmt(st.basic.date) : ""],
      [st.basic ? "now" : "next", "Policy confirmed", st.basic ? "Policy follows by email · cover backdated to " + R.fmt(f.arrival) : "Due " + R.fmt(r.deadline), ""],
      ["next", "Tell the residents’ office", "Some municipalities ask for proof of insurance", ""]];
    else if (r.kind === "exemption") items = [
      ["done", "Application prepared", "From your consultation", ""],
      [st.sent ? "done" : "now", "Submitted by you", "In the official online form, with your documents", st.sent ? R.fmt(st.sentAt) : "Due " + R.fmt(r.deadline)],
      [st.received ? "done" : st.sent ? "now" : "next", "Received by " + r.authShort, st.received ? "Reference " + st.ref : "Waiting for confirmation", ""],
      [st.decision ? "done" : st.received ? "now" : "next", "Under review", st.decision ? "Reviewed" : "Your current insurance covers you meanwhile. Nothing to do.", ""],
      [st.decision ? "done" : "next", "Decision", st.decision ? "Exemption approved until " + R.fmt(f.end) : r.authShort + " decides", st.decision ? R.fmt(st.decisionAt) : ""]];
    else items = [["done", "Route", r.title, ""], ["now", "Next step", r.detail, ""]];
    for (const h of st.history) items.unshift(["change", "Earlier application replaced", `${h.ref || "Draft"} · your situation changed`, h.sentAt ? R.fmt(h.sentAt) : ""]);
    $("timeline").innerHTML = items.map(([c, t, s, time]) => `<li class="tl ${c}"><i>${c === "done" ? "✓" : c === "change" ? "!" : c === "now" ? "●" : ""}</i><div><b>${esc(t)}</b><small>${esc(s)}</small></div><time>${esc(time)}</time></li>`).join("");
    $("sim").hidden = !(st.received && !st.decision && r.kind === "exemption");
    $("messages").innerHTML = st.inbox.length ? st.inbox.map(m => `<button class="mail ${m.unread ? "unread" : ""}" data-mail="${esc(m.id)}"><span class="from" data-brand="${esc(m.from)}" style="${m.from === "SC" ? "background:var(--blue)" : m.from !== "SVA Zürich" ? "background:#2b4fa8" : ""}">${esc(m.from === "SVA Zürich" ? "SVA" : m.from)}</span><div><b>${esc(m.subject)}</b><small>${esc(m.sm || "")} · ${R.fmt(m.date)}</small></div><span class="tag">${m.unread ? "New" : ""}</span></button>`).join("")
      : '<p class="empty">Replies from authorities and insurers appear here, explained in plain English.</p>';
    $("messages").querySelectorAll("[data-mail]").forEach(b => b.onclick = () => openLetter(b.dataset.mail));
  }
  function openLetter(id) {
    const m = st.inbox.find(x => x.id === id); if (!m) return;
    m.unread = false; save(); renderCase();
    $("letter-title").textContent = m.subject.split(" · ")[0];
    $("letter-sub").textContent = "From " + (m.from === "SC" ? "StudentCover" : m.from.length <= 3 ? "your insurer" : m.from) + " · " + R.fmt(m.date) + (m.from === "SVA Zürich" ? " · forwarded from your email" : m.from !== "SC" ? " · via the partner channel (simulated)" : "");
    $("letter-seg").hidden = !m.de;
    const show = plain => {
      $("lt-orig").setAttribute("aria-pressed", !plain); $("lt-plain").setAttribute("aria-pressed", plain);
      $("letter-body").innerHTML = plain || !m.de
        ? `<div class="plain">${m.en.map((t, i) => `<div><i>${i ? i : "✓"}</i>${esc(t)}</div>`).join("")}</div>`
        : `<div class="paper"><div class="lh"><b>${esc(m.from)}</b><span>Zürich, ${R.fmtDe(m.date)}<br>Referenz ${esc(st.ref)}</span></div><h3>${esc(m.subject.split(" · ")[1] || m.subject)}</h3>${m.de.map(p => `<p>${esc(p)}</p>`).join("")}</div>`;
    };
    $("lt-orig").onclick = () => show(false); $("lt-plain").onclick = () => show(true);
    show(id !== "decision");
    $("dlg-letter").showModal();
  }
  $("time-jump").onclick = () => {
    const later = R.addDays(today(), 21), d = new Date(later + "T00:00:00Z");
    $("later-month").textContent = d.toLocaleString("en", { month: "short", timeZone: "UTC" }).toUpperCase(); $("later-day").textContent = d.getUTCDate();
    $("later").hidden = false;
    setTimeout(() => {
      $("later").hidden = true; st.clock += 21; st.decision = true; st.decisionAt = today();
      addMail({ ...R.decision(st.f, st.ref, today()), sm: "Exemption approved · valid until " + R.fmt(st.f.end) + " · forwarded from your email" });
      st.unread = 0; save(); renderCase(); renderChrome(); openLetter("decision");
    }, 1500);
  };

  /* adviser chat about the case */
  const log = $("chat-log");
  function chatBubble(kind, who, html) { const d = document.createElement("div"); d.className = "msg " + kind; d.innerHTML = `<small>${esc(who)}</small>${html}`; log.append(d); log.scrollTop = log.scrollHeight; return d; }
  function openChat() {
    if (!st.chat.length) st.chat.push(["adv", "Adviser", st.consultDone ? `Hi${st.f.name ? " " + esc(meName()) : ""}. I’m following your case and I’ll tell you when something happens. Ask me anything, or tell me if something changes, like a new job.` : "Hi. Finish the consultation first, then I can follow your case here."]);
    log.innerHTML = ""; for (const [k, w, h] of st.chat) chatBubble(k, w, h);
    $("chips").innerHTML = st.consultDone ? ["When is my deadline?", st.f.work === "yes" ? "Do I need accident insurance?" : "I’m starting a student job", "What about skiing?"].map(t => `<button class="chip">${t}</button>`).join("") : "";
    $("chips").querySelectorAll(".chip").forEach(b => b.onclick = () => ask(b.textContent));
  }
  const reply = (html, delay = 700) => new Promise(r => {
    const t = chatBubble("adv", "Adviser", '<span class="typing"><i></i><i></i><i></i></span>');
    setTimeout(() => { t.remove(); st.chat.push(["adv", "Adviser", html]); chatBubble("adv", "Adviser", html); save(); r(); }, delay);
  });
  async function ask(text) {
    text = text.trim(); if (!text) return;
    st.chat.push(["me", meName(), esc(text)]); chatBubble("me", meName(), esc(text)); save();
    const before = R.route(st.f).id;
    if (SCKey.has()) {
      const t = chatBubble("adv", "Adviser", '<span class="typing"><i></i><i></i><i></i></span>');
      try {
        const history = st.chat.slice(-16).map(([k, , h]) => ({ role: k === "me" ? "user" : "assistant", content: h.replace(/<[^>]+>/g, " ") }));
        const ctx = { submitted: st.sent, reference: st.ref, received: st.received, decision: st.decision, basicInsurance: st.basic, liability: st.liab, route: R.route(st.f).short, today: today() };
        const turn = await SCAI.json({ instructions: R.instructions(st.f, today()) + "\nThe consultation is finished. Now answer follow-up questions about the case in two to four sentences. If the student reports a change, record it with updates. Case status (data): " + JSON.stringify(ctx), input: history, schema: R.turnSchema, name: "case_turn" });
        t.remove();
        const keys = []; for (const u of turn.updates || []) { const k = R.applyField(st.f, u.field, u.value); if (k) keys.push(...k); }
        st.chat.push(["adv", "Adviser", esc(turn.reply)]); chatBubble("adv", "Adviser", esc(turn.reply)); save();
        if (keys.length) changed(keys, before);
      } catch (e) { t.remove(); chatBubble("adv", "Adviser", esc(e.message)); }
      return;
    }
    if (st.askHours) {
      st.askHours = false; st.f.work = "yes"; st.f.jobStart = today();
      const h = R.hoursOf(text) || parseFloat(text); if (h) st.f.hours = h;
      const emp = /(?:at|for|with)\s+(.+?)(?:[.,]|$)/i.exec(text); if (emp) st.f.employer = emp[1];
      const r = R.route(st.f);
      await reply(`Thanks. ${r.id !== before ? `<b>That changes your route:</b> ${esc(r.title)}. ${esc(r.detail)}` : "Your route stays the same."} ${st.f.hours >= 8 ? "From 8 hours a week, your employer also covers accidents." : ""} Your plan is updated.`, 1100);
      changed(["work"], before); return;
    }
    const a = R.offline(text, st.f, st);
    if (a.ask === "hours") st.askHours = true;
    save(); return reply(a.reply);
  }
  $("chat-form").onsubmit = e => { e.preventDefault(); const v = $("chat-input").value; $("chat-input").value = ""; if (st.consultDone) ask(v); };

  /* ---------- documents ---------- */
  function renderDocs() {
    const rows = [];
    for (const d of R.docsNeeded(st.f)) if (st.docs[d.id]) rows.push(`<li class="doc"><span class="ic">${icon("doc")}</span><div><b>${esc(d.label.split(":")[0])}</b><small>${esc(st.docs[d.id])}${files[d.id] ? "" : " · name only"}</small></div><span class="pill ok">Stored here</span></li>`);
    if (st.consultDone) {
      rows.push(`<li class="doc"><span class="ic">${icon("doc")}</span><div><b>Your plan</b><small>StudentCover_plan.txt</small></div><a href="#" data-dl="plan">${icon("download")} Download</a></li>`);
      const r = R.route(st.f);
      if (r.deadline && r.kind !== "none") rows.push(`<li class="doc"><span class="ic">${icon("calendar")}</span><div><b>Deadlines for your calendar</b><small>StudentCover-deadlines.ics</small></div><a href="#" data-dl="ics">${icon("download")} Download</a></li>`);
      if (r.kind === "exemption") rows.push(`<li class="doc"><span class="ic">${icon("doc")}</span><div><b>Pre-flight sheet for the official form</b><small>PDF, generated in your browser</small></div><a href="#" data-dl="sheet">${icon("download")} Open</a></li>`);
    }
    for (const m of st.inbox.filter(m => m.de)) rows.push(`<li class="doc"><span class="ic">${icon("doc")}</span><div><b>${esc(m.subject)}</b><small>${esc(m.from)} · ${R.fmt(m.date)}</small></div><a href="#" data-letter="${esc(m.id)}">Open</a></li>`);
    $("doclib").innerHTML = rows.join("") || '<p class="empty">Documents you add and files StudentCover prepares appear here.</p>';
    $("doclib").querySelectorAll("[data-dl]").forEach(a => a.onclick = e => {
      e.preventDefault();
      if (a.dataset.dl === "ics") ics();
      if (a.dataset.dl === "sheet") showPdf(sheetPdf(), "Pre-flight sheet", "Your answers in the order of the official form");
      if (a.dataset.dl === "plan") download(new Blob([planText()], { type: "text/plain" }), "StudentCover_plan.txt");
    });
    $("doclib").querySelectorAll("[data-letter]").forEach(a => a.onclick = e => { e.preventDefault(); openLetter(a.dataset.letter); });
  }
  function planText() {
    const p = R.plan(st.f, today()), s = R.summaries(st.f);
    return [`StudentCover plan · ${st.f.name || ""} · ${R.fmt(today())}`, "", "YOUR CASE", ...R.facts.map(x => `${x.label}: ${s[x.key] || "–"}`), "",
      "HEALTH INSURANCE ROUTE", p.route.title, p.route.detail, p.route.deadline ? "Deadline: " + R.fmt(p.route.deadline) : "", "",
      "PLAN", ...p.items.map(i => `- ${i.kicker}: ${i.title}. ${i.body}`), "",
      "Classroom prototype. Simplified rules; only the authority or an insurer can confirm your situation. Insurers are fictional."].join("\n");
  }

  /* ---------- toast ---------- */
  let toastAction;
  function toast(ic, title, text, action) {
    $("toast-ic").textContent = ic === "SVA Zürich" ? "SVA" : ic; $("toast-ic").dataset.kind = ic === "SVA" || ic === "SVA Zürich" ? "" : /^(KI|LD|UF|NH|AK|HC|LH|RV)$/.test(ic) ? ic : "SC"; $("toast-title").textContent = title; $("toast-text").textContent = text;
    $("toast-open").hidden = !action; toastAction = action; $("toast").hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { $("toast").hidden = true; }, 9000);
  }
  $("toast-open").onclick = () => { $("toast").hidden = true; toastAction && toastAction(); };
  $("toast-x").onclick = () => { $("toast").hidden = true; };

  /* ---------- settings: bring your own key ---------- */
  let afterKey = null;
  function openSettings(message, then) {
    afterKey = then || null;
    $("key-input").value = ""; $("key-input").placeholder = SCKey.has() ? "Saved: " + SCKey.masked() : "sk-…";
    $("key-remember").checked = SCKey.remembered();
    const m = SCKey.models(); $("m-realtime").value = m.realtime; $("m-chat").value = m.chat; $("m-voice").value = m.voice;
    status(message || (SCKey.has() ? "A key is saved in this browser." : "No key saved. Guided mode works without one."), "");
    $("dlg-settings").showModal();
  }
  function status(text, tone) { $("key-status").textContent = text; $("key-status").dataset.tone = tone; }
  function storeFromForm() {
    const k = $("key-input").value.trim();
    if (k) SCKey.set(k, $("key-remember").checked);
    else if (SCKey.has()) SCKey.set(SCKey.get(), $("key-remember").checked);
    SCKey.setModels({ realtime: $("m-realtime").value, chat: $("m-chat").value, voice: $("m-voice").value });
  }
  $("ai-status").onclick = () => openSettings();
  // Full-screen recommendation on every visit without a key.
  const gate = $("nokey-gate");
  function closeGate() { gate.hidden = true; document.body.classList.remove("gated"); }
  if (!SCKey.has()) { gate.hidden = false; document.body.classList.add("gated"); setTimeout(() => $("gate-add").focus(), 50); }
  $("gate-add").onclick = () => { closeGate(); openSettings("Paste your OpenAI API key. It stays in this browser."); };
  $("gate-preview").onclick = closeGate;
  gate.addEventListener("keydown", e => { if (e.key === "Escape") closeGate(); });
  $("open-settings").onclick = () => openSettings();
  $("key-form").onsubmit = e => {
    e.preventDefault();
    const k = $("key-input").value.trim();
    if (k && !/^sk-/.test(k)) return status("That doesn’t look like an OpenAI key (they start with sk-).", "bad");
    storeFromForm(); renderChrome();
    $("dlg-settings").close();
    if (afterKey && SCKey.has()) { const f = afterKey; afterKey = null; f(); }
  };
  $("key-test").onclick = async () => {
    storeFromForm(); renderChrome();
    if (!SCKey.has()) return status("Enter a key first.", "bad");
    status("Checking with OpenAI…", "");
    try { await SCAI.test(); status("The key works. Voice and chat are ready.", "ok"); }
    catch (e) { status(e.message, "bad"); }
  };
  $("key-clear").onclick = () => { SCKey.clear(); $("key-input").value = ""; $("key-input").placeholder = "sk-…"; status("Key removed from this browser.", "ok"); renderChrome(); };
  $("start-over").onclick = () => { if (confirm("Start over? Your answers, plan and requests in this browser are cleared. Your AI key stays.")) $("reset-case").onclick(); };
  $("reset-case").onclick = () => { resetting = true; try { localStorage.removeItem(KEY); } catch {} location.replace(location.pathname); };
  SCKey.onChange(renderChrome);

  /* ---------- start ---------- */
  if (new URLSearchParams(location.search).has("reset")) { resetting = true; localStorage.removeItem(KEY); location.replace(location.pathname); return; }
  renderFacts(); renderTranscript(); renderChrome();
  if (st.mode && st.transcript.length) {
    stage.dataset.started = "1"; $("call-foot").hidden = false; callCard.classList.add("live"); requestAnimationFrame(fitCall);
    $("call-sub").textContent = st.consultDone ? "Consultation complete" : st.mode === "guided" ? GUIDED_SUB : "Continue by chat";
    $("back-modes").hidden = st.consultDone;
    setMode("idle", st.consultDone ? "Consultation complete" : "Welcome back");
    if (!st.consultDone && st.mode === "guided" && st.qi >= 0) { qi = st.qi; waiting = true; renderQuick(R.questions[qi]); setMode("listening", "Your turn"); }
    if (st.consultDone) { $("type-input").placeholder = "Ask a follow-up question…"; followUps(); }
    if (!st.consultDone && st.mode === "guided") guidedProgress();
    if (!st.consultDone && st.mode === "voice") st.mode = "chat";
  }
  if (new URLSearchParams(location.search).has("example")) { history.replaceState(null, "", location.pathname); if (!st.consultDone) setTimeout(() => $("use-example").click(), 300); }
  const startView = location.hash.slice(1);
  history.replaceState({ view: titles[startView] ? startView : st.view || "consult" }, "", "#" + (titles[startView] ? startView : st.view || "consult"));
  go(titles[startView] ? startView : st.view || "consult", true);
})();
