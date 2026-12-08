(() => {
  "use strict";
  const S = window.SCStory;
  const $ = id => document.getElementById(id);
  const KEY = "studentcover.case.v1";
  const ICON = {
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
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>'
  };
  const icon = (name, cls = "") => `<svg viewBox="0 0 24 24" class="${cls}">${ICON[name] || ""}</svg>`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  const fresh = () => ({
    view: "consult", facts: {}, flags: {}, transcript: [], consultDone: false,
    docs: { ehic: true, enrol: false, contract: false }, enrolName: "", liab: null, opened: false,
    sent: false, received: false, decision: false, update: null, chat: [], jobStep: 0,
    unread: 0, planSeen: false
  });
  let st = fresh();
  let resetting = false;
  function resetCase() {
    // Stop any pending save from writing the old case back before the reload.
    resetting = true;
    try { localStorage.removeItem(KEY); } catch {}
    location.replace(location.pathname);
  }
  if (new URLSearchParams(location.search).has("reset")) { try { localStorage.removeItem(KEY); } catch {} history.replaceState(null, "", location.pathname); }
  try { const saved = JSON.parse(localStorage.getItem(KEY)); if (saved && saved.consultDone) st = { ...st, ...saved }; } catch {}
  const save = () => { if (resetting) return; try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };

  /* ---------- navigation ---------- */
  const titles = {
    consult: ["Adviser", "Talk to your adviser"], plan: ["My plan", "Your semester in Zurich"],
    request: ["Requests", "Exemption application"], case: ["Inbox", "Your application"], docs: ["Documents", "Your documents"]
  };
  // Leaving the adviser screen silences the adviser.
  function stopVoice() {
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch {}
    const el = playFile.current; if (el) { el.pause(); el.onended && el.onended(); playFile.current = null; }
  }
  function go(view) {
    if (view !== "consult") stopVoice();
    st.view = view;
    for (const v of Object.keys(titles)) $("view-" + v).hidden = v !== view;
    document.querySelectorAll(".nav").forEach(b => { if (b.dataset.go === view) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    $("crumb").textContent = titles[view][0]; $("title").textContent = titles[view][1];
    $("back-plan").hidden = !["request", "case", "docs"].includes(view) || !st.consultDone;
    if (view === "plan") { st.planSeen = true; renderPlan(); }
    if (view === "request") renderRequest();
    if (view === "case") { st.unread = 0; renderCase(); openChat(); }
    if (view === "docs") renderDocs();
    renderChrome(); save(); window.scrollTo(0, 0);
  }
  document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); go(b.dataset.go); }));
  function renderChrome() {
    $("nav-plan-dot").hidden = !(st.consultDone && !st.planSeen);
    $("nav-inbox-badge").hidden = !st.unread; $("nav-inbox-badge").textContent = st.unread;
    $("bell-badge").hidden = !st.unread; $("bell-badge").textContent = st.unread;
    const dm = $("deadline-mini");
    dm.hidden = !st.consultDone;
    if (st.decision) dm.innerHTML = "<small>Exemption valid until</small><b>13 Feb 2027</b><span>Reminder on 30 Jan</span>";
    else if (st.sent) dm.innerHTML = "<small>Application</small><b>With SVA Zürich</b><span>Submitted 28 Sep 2026</span>";
    else dm.innerHTML = "<small>Next deadline</small><b>14 Dec 2026</b><span>Health insurance</span>";
  }
  $("bell").onclick = () => { if (st.sent) go("case"); };

  /* ---------- consultation ---------- */
  const facts = $("facts");
  function renderFacts(flashKey) {
    facts.innerHTML = S.facts.map(f => {
      const v = st.facts[f.key], flag = st.flags[f.key];
      return `<div class="fact ${v ? "filled" : ""} ${flag ? "flagged" : ""} ${flashKey && flashKey.includes(f.key) ? "flash" : ""}"><span class="ic">${icon(f.icon)}</span><div><dt>${f.label}</dt><dd>${v ? esc(v) : "Not discussed yet"}</dd></div><span class="st">${v ? (flag || "✓") : ""}</span></div>`;
    }).join("");
    const n = S.facts.filter(f => st.facts[f.key]).length;
    $("cf-bar").style.width = (n / S.facts.length * 100) + "%";
    $("cf-count").textContent = n + " of " + S.facts.length + " facts";
  }
  const tr = $("transcript");
  function bubble(kind, who, text, extra = "") {
    const d = document.createElement("div");
    d.className = "msg " + kind;
    d.innerHTML = `<small>${who}</small>${esc(text)}${extra}`;
    tr.append(d); tr.scrollTop = tr.scrollHeight; return d;
  }
  // Keep the newest message in view when the area above or below the transcript changes size.
  if (window.ResizeObserver) new ResizeObserver(() => { tr.scrollTop = tr.scrollHeight; }).observe(tr);
  function renderTranscript() {
    tr.innerHTML = "";
    for (const [k, w, t] of st.transcript) bubble(k, w, t);
    if (st.consultDone) planButton();
  }
  function planButton() {
    if (document.querySelector(".next-cta")) return;
    const d = document.createElement("div"); d.className = "next-cta";
    d.innerHTML = `<button class="primary lg" id="to-plan">See your plan ${'<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'}</button>`;
    // In the call footer, so it stays on screen however long the transcript gets.
    const foot = $("call-foot"); foot.hidden = false; $("type-form").hidden = true; $("skip").hidden = true; foot.classList.add("done"); foot.append(d); tr.scrollTop = tr.scrollHeight;
    $("to-plan").onclick = () => go("plan");
  }
  // During the call the card fills the window below the header: the transcript scrolls inside it,
  // so the latest message and the footer buttons stay visible on a projector or laptop.
  const callCard = document.querySelector(".call");
  function fitCall() {
    if (!callCard.classList.contains("live")) return;
    if (matchMedia("(max-width:760px)").matches) { callCard.style.height = ""; return; }
    const top = callCard.getBoundingClientRect().top + scrollY;
    callCard.style.height = Math.max(460, innerHeight - top - 18) + "px";
    tr.scrollTop = tr.scrollHeight;
  }
  addEventListener("resize", fitCall);

  const stage = $("stage"), label = $("stage-label"), caption = $("live-caption");
  const wave = $("wave"); const bars = Array.from({ length: 32 }, () => { const i = document.createElement("i"); wave.append(i); return i; });
  let paused = false, listenPaused = false, pauseWaiters = [], pausedAt = 0, mode = "idle", turn = -1, lastShown = -1, answered = 0, waiting = false, skipping = false, voiceOn = true, timerStart = 0, timerId = 0;
  let mic, analyser, samples, raf = 0, recog, recogActive = false, synthPulse = 0;
  function setMode(m, text) { mode = m; stage.dataset.mode = m; if (text !== undefined) label.textContent = text; }
  let audioCtx, voiceAnalyser, voiceSamples, voiceFiles = {}, hearingSince = 0, lastHeard = 0;
  // Adviser video: voice/<id>.mp4 per statement plus voice/listening.mp4 as the loop between them.
  // Used only when the loop and at least one statement exist; otherwise the orb and the MP3s stay.
  const avatar = $("avatar"), avIdle = $("av-idle"), avTalk = $("av-talk");
  let videoFiles = {}, talkAnalyser = null;
  const headOk = async url => { try { return (await fetch(url, { method: "HEAD", cache: "no-store" })).ok; } catch { return false; } };
  async function loadVideos() {
    if (!/^https?:$/.test(location.protocol)) return;
    const ids = [...S.turns.flatMap(t => t.ack ? [t.id, t.ack.id] : [t.id]), "summary"];
    const found = {};
    const [loop] = await Promise.all([headOk("voice/listening.mp4"), ...ids.map(async id => { if (await headOk("voice/" + id + ".mp4")) found[id] = "voice/" + id + ".mp4"; })]);
    if (!loop || !Object.keys(found).length) return;
    videoFiles = found;
    avIdle.src = "voice/listening.mp4"; avatar.hidden = false; stage.dataset.video = "1";
    avIdle.play().catch(() => {});
  }
  const videosReady = loadVideos();
  function playVideo(url) {
    return new Promise(resolve => {
      try {
        if (!talkAnalyser && audioCtx) {
          const src = audioCtx.createMediaElementSource(avTalk);
          talkAnalyser = audioCtx.createAnalyser(); talkAnalyser.fftSize = 512;
          src.connect(talkAnalyser); talkAnalyser.connect(audioCtx.destination);
        }
      } catch {}
      if (talkAnalyser) { voiceAnalyser = talkAnalyser; voiceSamples = new Uint8Array(512); voiceAnalyser.active = true; }
      let finished = false;
      const done = () => {
        if (finished) return; finished = true;
        avatar.dataset.talking = ""; if (voiceAnalyser) voiceAnalyser.active = false;
        avTalk.onended = avTalk.onerror = avTalk.onplaying = null; resolve();
      };
      avTalk.onended = done; avTalk.onerror = done;
      avTalk.onplaying = () => { avatar.dataset.talking = "1"; };
      playFile.current = avTalk;
      avTalk.src = url;
      avTalk.play().catch(done);
    });
  }
  const level = (an, buf) => { an.getByteTimeDomainData(buf); let sum = 0; for (const v of buf) sum += ((v - 128) / 128) ** 2; return Math.sqrt(sum / buf.length); };
  function loop() {
    let lvl = 0;
    if (mode === "listening") {
      const now = performance.now();
      if (analyser && audioCtx?.state === "running") {
        const rms = level(analyser, samples);
        lvl = Math.min(1, rms * 10);
        bars.forEach((b, i) => { const s = samples[Math.floor(i * samples.length / bars.length)]; b.style.setProperty("--h", Math.max(.07, Math.min(1, Math.abs(s - 128) / 26 + rms * 2.5)).toFixed(2)); });
        if (rms > .022) { lastHeard = now; if (!hearingSince) hearingSince = now; }
      } else {
        const t = now / 180; bars.forEach((b, i) => b.style.setProperty("--h", (.08 + .1 * Math.abs(Math.sin(t + i))).toFixed(2)));
      }
      const hearing = now - lastHeard < 700 || caption.textContent.length > 0;
      if (!hearing) hearingSince = 0;
      stage.dataset.hearing = hearing ? "1" : "";
      label.textContent = hearing ? "Hearing you…" : "Your turn · listening";
    } else if (mode === "speaking") {
      stage.dataset.hearing = "";
      if (voiceAnalyser && voiceAnalyser.active) lvl = Math.min(1, level(voiceAnalyser, voiceSamples) * 7);
      else { synthPulse += .16; lvl = .35 + .3 * Math.abs(Math.sin(synthPulse)) * Math.abs(Math.sin(synthPulse * .37)); }
    } else stage.dataset.hearing = "";
    stage.style.setProperty("--lvl", lvl.toFixed(3));
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);
  function tick() { const s = Math.floor((Date.now() - timerStart) / 1000); $("call-time").textContent = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); }

  // Recorded adviser voice: app/voice/<id>.mp3 if present, otherwise the browser voice.
  async function loadVoices() {
    const ids = [...S.turns.flatMap(t => t.ack ? [t.id, t.ack.id] : [t.id]), "summary"];
    await Promise.all(ids.map(async id => {
      try { const r = await fetch("voice/" + id + ".mp3", { method: "HEAD", cache: "no-store" }); if (r.ok) voiceFiles[id] = "voice/" + id + ".mp3"; } catch {}
    }));
  }
  function playFile(url) {
    return new Promise(resolve => {
      const el = new Audio(url); el.preload = "auto";
      try {
        const src = audioCtx.createMediaElementSource(el);
        voiceAnalyser = audioCtx.createAnalyser(); voiceAnalyser.fftSize = 512; voiceSamples = new Uint8Array(512);
        src.connect(voiceAnalyser); voiceAnalyser.connect(audioCtx.destination); voiceAnalyser.active = true;
      } catch {}
      const done = () => { if (voiceAnalyser) voiceAnalyser.active = false; resolve(); };
      el.onended = done; el.onerror = done;
      playFile.current = el;
      el.play().catch(done);
    });
  }
  function speak(text, id) {
    if (skipping) return sleep(250);
    if (voiceOn && id && videoFiles[id] && audioCtx) return playVideo(videoFiles[id]);
    if (voiceOn && id && voiceFiles[id] && audioCtx) return playFile(voiceFiles[id]);
    return new Promise(resolve => {
      const done = () => { clearTimeout(guard); resolve(); };
      const guard = setTimeout(done, Math.max(2500, text.length * 62));
      if (!voiceOn || !window.speechSynthesis) { clearTimeout(guard); setTimeout(resolve, Math.min(2600, 900 + text.length * 14)); return; }
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const voices = speechSynthesis.getVoices();
      u.voice = voices.find(v => /Google UK English Female|Samantha|Serena|Karen|Moira/i.test(v.name)) || voices.find(v => /^en[-_](GB|US)/i.test(v.lang)) || null;
      u.lang = u.voice?.lang || "en-GB"; u.rate = 1.04;
      u.onend = u.onerror = done;
      speechSynthesis.speak(u);
    });
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // Pause: the presenter can hold the conversation, e.g. to talk to the audience.
  const untilResumed = () => paused && !skipping ? new Promise(r => pauseWaiters.push(r)) : Promise.resolve();
  function setPaused(on) {
    if (on === paused || st.consultDone || turn < 0) return;
    paused = on;
    $("pause").querySelector("span").textContent = on ? "Resume consultation" : "Pause consultation"; $("pause").setAttribute("aria-pressed", on);
    if (on) micOff(); else micOn();
    stage.dataset.paused = on ? "1" : "";
    if (on) {
      pausedAt = Date.now(); clearInterval(timerId);
      if (mode === "listening") { stopListening(); caption.textContent = ""; listenPaused = true; setMode("paused", "Paused · microphone off"); }
    } else {
      timerStart += Date.now() - pausedAt; tick(); timerId = setInterval(tick, 1000);
      if (listenPaused) { listenPaused = false; setMode("listening", "Your turn · listening"); waiting = true; listen(); }
      pauseWaiters.splice(0).forEach(r => r());
    }
  }

  let settleTimer = 0;
  function setupRecognition() {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) { $("type-input").placeholder = "Type your answer…"; return; }
    recog = new R(); recog.lang = "en-US"; recog.interimResults = true; recog.continuous = true; recog.maxAlternatives = 1;
    recog.onresult = e => {
      if (!waiting) return;
      let text = "", isFinal = false;
      for (let i = e.resultIndex; i < e.results.length; i++) { text += e.results[i][0].transcript; if (e.results[i].isFinal) isFinal = true; }
      let all = ""; for (const r of e.results) all += r[0].transcript;
      all = all.trim(); if (!all) return;
      caption.textContent = all; lastHeard = performance.now();
      clearTimeout(settleTimer);
      // Accept the answer when Chrome marks it final, or after a short pause in speech.
      settleTimer = setTimeout(() => { if (waiting) answer(all.charAt(0).toUpperCase() + all.slice(1)); }, isFinal ? 350 : 1400);
    };
    // Restart while waiting. Chrome runs one recognition at a time: if another tab takes it, ours ends at once,
    // so back off instead of fighting, and only listen while this tab is the visible one.
    recog.onend = () => {
      recogActive = false;
      const quick = performance.now() - recogStartedAt < 1200;
      quickEnds = quick ? quickEnds + 1 : 0;
      if (quickEnds >= 3) micNote("Speech recognition is busy, maybe in another tab with this demo. Close other tabs, or type below.");
      if (waiting && !skipping && mode === "listening") setTimeout(listen, quick ? Math.min(3000, 250 * quickEnds) : 150);
    };
    recog.onerror = e => {
      recogActive = false;
      if (e.error === "aborted" || e.error === "no-speech") return;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { recog = null; micNote("Microphone blocked for speech. Allow it in the address bar, or type below."); }
      else if (e.error === "network") micNote("Speech recognition needs an internet connection. Type below instead.");
      else if (e.error === "audio-capture") micNote("No microphone found. Type below instead.");
    };
  }
  function micNote(t) { caption.textContent = ""; $("type-input").placeholder = t; }
  let recogStartedAt = 0, quickEnds = 0;
  function listen() {
    if (!recog || recogActive || !waiting || document.hidden) return;
    try { recog.start(); recogActive = true; recogStartedAt = performance.now(); } catch {}
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if (recog && recogActive) try { recog.abort(); } catch {} }
    else if (waiting && mode === "listening") { quickEnds = 0; listen(); }
  });
  function stopListening() { waiting = false; clearTimeout(settleTimer); if (recog && recogActive) try { recog.abort(); } catch {} recogActive = false; }

  // Pause turns the microphone fully off (Chrome's mic indicator goes out); resume asks for it again.
  function micOff() { stopListening(); mic?.getTracks().forEach(t => t.stop()); mic = null; analyser = null; }
  async function micOn() {
    if (mic || liveEnded) return;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (audioCtx) { const src = audioCtx.createMediaStreamSource(mic); analyser = audioCtx.createAnalyser(); analyser.fftSize = 1024; samples = new Uint8Array(analyser.fftSize); src.connect(analyser); }
    } catch {}
  }
  let liveEnded = false;
  async function startCall() {
    // Create and resume audio inside the click, so Chrome lets it run.
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch {}
    callCard.classList.add("live"); scrollTo({ top: 0 });
    $("start-call").hidden = true; $("rec").hidden = false; $("call-foot").hidden = false; $("skip").hidden = true; $("pause").hidden = false;
    $("call-sub").textContent = "Voice consultation · English";
    fitCall();
    timerStart = Date.now(); tick(); timerId = setInterval(tick, 1000);
    setMode("thinking", "Connecting…");
    const voices = loadVoices();
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (audioCtx) {
        await audioCtx.resume();
        const src = audioCtx.createMediaStreamSource(mic); analyser = audioCtx.createAnalyser(); analyser.fftSize = 1024;
        samples = new Uint8Array(analyser.fftSize); src.connect(analyser);
      }
    } catch { micNote("Microphone not available. Type your answer below."); }
    setupRecognition();
    await voices; await videosReady; await sleep(500);
    nextTurn();
  }
  $("start-call").onclick = startCall;

  async function nextTurn() {
    if (paused) { setMode("paused", "Paused"); caption.textContent = ""; await untilResumed(); }
    if (skipping) return;
    turn++;
    if (turn >= S.turns.length) return finish();
    const t = S.turns[turn];
    setMode("thinking", "Adviser is thinking…"); caption.textContent = "";
    await sleep(turn === 0 ? 200 : 650);
    if (skipping) return;
    setMode("speaking", "Adviser speaking");
    st.transcript.push(["adv", "Adviser", t.q]); bubble("adv", "Adviser", t.q); lastShown = turn;
    await speak(t.q, t.id);
    if (skipping) return;
    if (turn >= 1) $("skip").hidden = false;
    if (paused) { setMode("paused", "Paused"); caption.textContent = ""; await untilResumed(); if (skipping) return; }
    setMode("listening", "Your turn · listening"); caption.textContent = "";
    waiting = true; listen();
  }
  function apply(t) {
    Object.assign(st.facts, t.set);
    for (const [k, v] of Object.entries(t.flag || {})) { if (v) st.flags[k] = v; else delete st.flags[k]; }
    renderFacts(Object.keys(t.set));
  }
  function answer(text) {
    if (!waiting) return;
    stopListening();
    const t = S.turns[turn];
    st.transcript.push(["me", "Nicolas", text]); bubble("me", "Nicolas", text);
    caption.textContent = "";
    apply(t); answered = turn + 1; save();
    if (t.last) return endLive();
    if (t.ack) acknowledge(t.ack); else nextTurn();
  }
  async function acknowledge(ack) {
    setMode("thinking", "Adviser is thinking…"); await sleep(500);
    if (skipping) return;
    setMode("speaking", "Adviser speaking");
    st.transcript.push(["adv", "Adviser", ack.text]); bubble("adv", "Adviser", ack.text);
    await speak(ack.text, ack.id);
    if (skipping) return;
    nextTurn();
  }
  async function scriptedAnswer() {
    if (!waiting) return;
    const t = S.turns[turn]; stopListening(); waiting = true;
    for (let i = 1; i <= t.a.length; i += 3) { caption.textContent = t.a.slice(0, i); await sleep(18); }
    answer(t.a);
  }
  $("type-form").onsubmit = e => { e.preventDefault(); const v = $("type-input").value.trim(); if (v && waiting) { $("type-input").value = ""; answer(v); } };
  $("voice-toggle").onclick = () => { voiceOn = !voiceOn; $("voice-toggle").textContent = voiceOn ? "Voice on" : "Voice off"; $("voice-toggle").setAttribute("aria-pressed", voiceOn); if (!voiceOn) { speechSynthesis?.cancel(); playFile.current?.pause(); playFile.current?.onended?.(); } };

  async function skip() {
    if (skipping || st.consultDone || turn < 0) return;
    skipping = true; stopListening(); if (paused) { paused = false; $("pause").querySelector("span").textContent = "Pause consultation"; $("pause").setAttribute("aria-pressed", false); stage.dataset.paused = ""; timerStart += Date.now() - pausedAt; tick(); timerId = setInterval(tick, 1000); pauseWaiters.splice(0).forEach(r => r()); } if (window.speechSynthesis) speechSynthesis.cancel(); playFile.current?.pause(); avatar.dataset.talking = ""; $("skip").hidden = true;
    setMode("thinking", "Completing from your profile…"); caption.textContent = "";
    for (let i = answered; i < S.turns.length; i++) {
      const t = S.turns[i];
      if (i > lastShown && !liveEnded) { st.transcript.push(["adv", "Adviser", t.q]); bubble("adv", "Adviser", t.q); await sleep(260); }
      st.transcript.push(["profile", "From your profile", t.a]); bubble("profile", "From your profile", t.a);
      apply(t); await sleep(420);
    }
    turn = S.turns.length; answered = S.turns.length;
    skipping = false; finish(liveEnded);
  }
  $("skip").onclick = skip;

  // After the arrival answer the live part is over: microphone off, no further adviser voice.
  // Nothing fills in by itself: the presenter presses "Complete with my profile answers" when ready.
  function endLive() {
    if (skipping || st.consultDone) return;
    liveEnded = true; micOff(); recog = null;
    if (window.speechSynthesis) speechSynthesis.cancel(); playFile.current?.pause(); avatar.dataset.talking = "";
    $("type-form").hidden = true; $("pause").hidden = true;
    const sk = $("skip"); sk.hidden = false; sk.classList.add("primary"); sk.classList.remove("secondary");
    stage.dataset.ended = "1";
    setMode("paused", "Microphone off · press “Complete with my profile answers”"); caption.textContent = "";
  }
  $("pause").onclick = () => setPaused(!paused);

  async function finish(quiet) {
    stopListening();
    setMode("thinking", "Preparing your plan…"); await sleep(quiet ? 500 : 900);
    if (!quiet) setMode("speaking", "Adviser speaking");
    st.transcript.push(["adv sum", "Your adviser", S.summary]); bubble("adv sum", "Your adviser", S.summary);
    st.consultDone = true; save(); renderChrome();
    $("skip").hidden = true; $("type-form").hidden = true; $("pause").hidden = true;
    planButton();
    if (!quiet) await speak(S.summary, "summary");
    setMode("idle", "Consultation complete"); clearInterval(timerId);
    $("rec").classList.add("ended");
    mic?.getTracks().forEach(t => t.stop());
  }

  /* ---------- plan ---------- */
  function ics() {
    const ev = (uid, date, title, desc) => `BEGIN:VEVENT\r\nUID:${uid}@studentcover\r\nDTSTAMP:20260928T090000Z\r\nDTSTART;VALUE=DATE:${date}\r\nSUMMARY:${title}\r\nDESCRIPTION:${desc}\r\nBEGIN:VALARM\r\nTRIGGER:-P1D\r\nACTION:DISPLAY\r\nDESCRIPTION:${title}\r\nEND:VALARM\r\nEND:VEVENT\r\n`;
    const body = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//StudentCover//EN\r\n" +
      ev("reminder", "20261130", "Reminder: health insurance exemption due in two weeks", "StudentCover: check that SVA Zürich has your application.") +
      ev("deadline", "20261214", "Deadline: health insurance (SVA Zürich)", "Three months after arrival in Zurich.") + "END:VCALENDAR\r\n";
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([body], { type: "text/calendar" })); a.download = "StudentCover-deadlines.ics"; a.click();
  }
  function renderPlan() {
    const g = $("plan-grid");
    g.innerHTML = S.plan.map((p, i) => {
      const cls = p.id === "sva" ? "primary-card" : p.id === "liability" ? "wide" : "";
      const status = p.id === "sva" && st.sent ? (st.decision ? "Approved" : "Submitted to SVA") : p.id === "liability" && st.liab ? "Application sent" : p.status;
      const pillCls = /Ready|Sent|Approved|Tracked/.test(status) ? "ok" : p.tone === "warn" ? "warn" : "blue";
      const filled = p.id === "sva" ? `<div class="offers"><div class="offer"><b>15 fields filled from your call</b><span>✓</span><small>Name, stay, insurer, EHIC, employment, route</small></div><div class="offer" style="background:#fff8ea"><b>1 document still needed</b><span>!</span><small>Enrolment confirmation from UZH</small></div></div>` : "";
      const lo = S.liability.offers;
      const offers = p.id !== "liability" ? "" : st.liab
        ? `<div class="offers"><div class="offer"><b>${esc(st.liab.insurer)} · ${esc(st.liab.product)}</b><span>CHF ${st.liab.monthly.toFixed(2)} / month</span><small>Application received · reference ${st.liab.ref} · policy to follow</small></div></div>`
        : `<div class="offers">${lo.filter(o => o.fits).slice(0, 2).map(o => `<div class="offer"><b>${esc(o.insurer)} · ${esc(o.product)}</b><span>CHF ${o.monthly.toFixed(2)} / month</span><small>${esc(o.tag || "Covers tenant damage")}</small></div>`).join("")}</div>`;
      let cta = "";
      if (p.id === "sva") cta = `<button class="primary" data-act="sva">${st.sent ? "Open application" : p.cta}</button>`;
      if (p.id === "deadline") cta = `<button class="secondary" data-act="ics">${icon("calendar")}${p.cta}</button>`;
      if (p.id === "liability") cta = st.liab ? "" : `<button class="secondary" data-act="liab">${p.cta}</button>`;
      return `<article class="card pc ${cls} ${p.tone}" style="animation-delay:${i * 70}ms"><div class="pc-top"><span class="ic">${icon(p.icon)}</span><span class="pill ${pillCls}">${status}</span></div><small class="k">${p.kicker}</small><h3>${p.title}</h3><p>${p.body}</p>${st.sent ? "" : filled}${offers}<div class="foot">${p.due && !st.sent ? `<span class="due">${p.due}</span>` : "<span></span>"}${cta}</div></article>`;
    }).join("");
    g.querySelectorAll("[data-act]").forEach(b => b.onclick = () => {
      if (b.dataset.act === "sva") go(st.sent ? "case" : "request");
      if (b.dataset.act === "ics") ics();
      if (b.dataset.act === "liab") openCompare();
    });
  }

  /* ---------- request ---------- */
  const fromCall = new Set(["Main home", "Reason", "End of stay", "Insurer", "Type", "Paid work in Switzerland"]);
  const srcTag = { call: "<em>From your call</em>", profile: '<em class="prof">From your profile</em>', you: '<em class="you">You do this</em>' };
  const haveDoc = k => k === "ehic" || (k === "enrol" && st.docs.enrol);
  const uploadMb = () => ["ehic", "enrol"].filter(haveDoc).reduce((a, k) => a + (S.docs[k].mb || 0), 0);
  function renderRequest() {
    $("form-groups").innerHTML = S.sva.steps.filter(g => g.rows).map(g => `<div class="fg"><h4>Step ${g.n} · ${g.title}</h4>${g.rows.map(([k, v, src]) =>
      `<div class="fr"><span>${k}</span><b>${esc(v)}</b><div class="fr-tail">${srcTag[src] || ""}</div></div>`).join("")}</div>`).join("")
      + `<div class="fg"><h4>Step 4 · Attachments</h4><p class="fg-note">The documents on the right are sent with your application.</p></div>`;
    const d = S.docs;
    const row = (k, have, extra = "") => `<li class="doc ${have ? "" : "missing"} ${extra}"><span class="ic">${icon(have ? "check" : "alert")}</span><div><b>${d[k].label}</b><small>${have ? esc(k === "enrol" && st.enrolName ? st.enrolName : d[k].name) : "Required by SVA · missing"}</small></div>${have ? '<span class="pill ok">Ready</span>' : `<button class="primary sm" data-up="${k}">${icon("upload")}Upload</button>`}</li>`;
    $("req-docs").innerHTML = row("ehic", true) + row("enrol", st.docs.enrol, st.justAdded ? "added" : "")
      + `<li class="doc optional"><span class="ic">${icon("doc")}</span><div><b>Residence permit</b><small>Not issued yet · SVA asks for it only if available</small></div><span class="pill">Skip</span></li>`;
    st.justAdded = false;
    $("req-docs").querySelectorAll("[data-up]").forEach(b => b.onclick = () => openUpload(b.dataset.up));
    const mb = uploadMb();
    const checks = [["All answers prepared", true], ["EHIC ready", true], ["Enrolment confirmation ready", st.docs.enrol], [`Within SVA’s ${S.sva.limitMb} MB upload limit (${mb.toFixed(1)} MB)`, mb <= S.sva.limitMb]];
    const ok = checks.filter(c => c[1]).length;
    $("readiness").innerHTML = `<div class="meter"><span>Readiness check</span><span>${ok} of ${checks.length}</span></div>` + checks.map(([t, v]) => `<div class="row ${v ? "" : "no"}"><i>${v ? "✓" : "!"}</i>${t}</div>`).join("");
    $("btn-send").disabled = ok < checks.length || st.sent;
    $("btn-done").disabled = !st.opened || st.sent;
    if (st.sent) $("btn-done").innerHTML = icon("check") + "Submitted to SVA Zürich";
    const done = [true, st.docs.enrol, st.sent, st.received];
    let nowSet = false;
    document.querySelectorAll("#stepper li").forEach((li, i) => { li.className = done[i] ? "done" : !nowSet ? (nowSet = true, "now") : ""; });
  }
  document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => b.closest("dialog").close());

  // uploads
  let uploadFor = "enrol";
  function openUpload(kind) {
    uploadFor = kind;
    const d = S.docs[kind];
    $("up-title").textContent = "Add " + d.label.toLowerCase();
    $("up-sub").textContent = kind === "enrol" ? "SVA needs proof that you are enrolled at UZH this semester." : "SVA needs your contract to see where and how much you work.";
    $("up-list").innerHTML = `<button class="up-item" id="up-pick"><span class="ic">${icon("doc")}</span><div><b>${d.name}</b><small>${kind === "enrol" ? "Downloads · from your UZH account" : "Downloads · from UZH Human Resources"}</small></div><span class="pill blue">Use</span></button>`;
    $("up-pick").onclick = () => attach(d.name);
    $("up-file").value = "";
    $("dlg-upload").showModal();
  }
  $("up-file").onchange = e => { const f = e.target.files[0]; if (f) attach(f.name); };
  function attach(name) {
    $("dlg-upload").close();
    if (uploadFor === "enrol") { st.docs.enrol = true; st.enrolName = name; st.justAdded = true; save(); renderRequest(); }
    else { st.docs.contract = true; st.contractName = name; save(); renderUpdate(); }
  }

  // What a recipient gets and what stays with the student, shown before anything is sent.
  const shareView = (sent, kept, who) => `<div class="share-col"><h4>${who} receives</h4><ul>${sent.map(t => `<li><i>✓</i>${t}</li>`).join("")}</ul></div><div class="share-col kept"><h4>Stays with you</h4><ul>${kept.map(t => `<li><i>–</i>${t}</li>`).join("")}</ul></div>`;
  // SVA only accepts its own online form: show what goes into it, then open it; the student submits there.
  $("btn-send").onclick = () => {
    $("send-share").innerHTML = shareView(S.svaShare.sent, S.svaShare.kept, "SVA Zürich");
    $("send-consent").checked = false; $("send-ok").disabled = true;
    $("dlg-send").showModal();
  };
  $("send-consent").onchange = e => { $("send-ok").disabled = !e.target.checked; };
  $("send-ok").onclick = () => { $("dlg-send").close(); window.open(S.sva.url, "_blank", "noopener"); st.opened = true; save(); renderRequest(); };
  // Pre-flight sheet: the prepared answers in SVA's step order, to keep next to SVA's form while filling it in.
  function openSheet() {
    const docs = ["ehic", "enrol"].filter(haveDoc).map(k => k === "enrol" && st.enrolName ? st.enrolName : S.docs[k].name);
    $("pdf-frame").src = URL.createObjectURL(SCPdf.sheet({ sva: S.sva, docs, date: "28 Sep 2026" }));
    $("dlg-pdf").showModal();
  }
  $("btn-sheet").onclick = openSheet;
  $("btn-done").onclick = () => $("dlg-done").showModal();
  $("done-ok").onclick = () => {
    $("dlg-done").close(); st.sent = true; save(); renderRequest();
    go("case");
    setTimeout(() => { st.received = true; if (st.view !== "case") st.unread++; save(); renderCase(); renderChrome(); toast("SVA", "SVA Zürich confirmed receipt", "Forwarded from your email · reference KVG-2026-48213. Nothing for you to do.", () => openLetter("receipt")); }, 4200);
  };

  /* ---------- liability comparison ---------- */
  const chf = n => "CHF " + n.toFixed(2);
  function openCompare() { renderCompare(st.liab ? "done" : "list", st.liab?.id); $("dlg-compare").showModal(); }
  const steps = n => `<ol class="cmp-steps">${["Compare", "Share and agree", "Sent"].map((t, i) => `<li class="${i < n ? "done" : i === n ? "now" : ""}"><i>${i < n ? "✓" : i + 1}</i>${t}</li>`).join("")}</ol>`;
  const logo = (x, cls = "cmp-logo") => `<span class="${cls}" data-brand="${x.short}">${x.short}</span>`;
  function renderCompare(stage, id) {
    const L = S.liability, o = L.offers.find(x => x.id === id);
    const body = $("cmp-body");
    if (stage === "list") {
      $("cmp-title").textContent = "Liability and household for your flat";
      $("cmp-sub").textContent = "Four partner insurers · compared for what you told your adviser";
      const order = [...L.offers].sort((a, b) => (b.fits - a.fits) || a.monthly - b.monthly);
      const best = order.find(x => x.fits)?.id;
      body.innerHTML = `${steps(0)}<div class="cmp-needs">${L.needs.map(n => `<span>${icon("check")}${esc(n)}</span>`).join("")}</div>
        <div class="cmp-list">${order.map((x, i) => `<div class="cmp-row ${x.fits ? "" : "nofit"} ${x.id === best ? "best" : ""}" style="animation-delay:${i * 70}ms">
          ${x.id === best ? '<span class="ribbon">Best match for you</span>' : ""}${logo(x)}
          <div class="cmp-name"><b>${esc(x.insurer)}</b><small>${esc(x.product)}</small>${x.tag ? `<em class="${x.fits ? "" : "bad"}">${esc(x.tag)}</em>` : ""}</div>
          <ul class="cmp-cover">${x.cover.map(([t, v]) => `<li class="${v === false ? "no" : ""}"><i>${v === false ? "✕" : v ? "✓" : "·"}</i>${esc(t)}</li>`).join("")}</ul>
          <div class="cmp-price"><b>${chf(x.monthly)}</b><small>per month · CHF ${Math.round(x.monthly * 12)} a year</small></div>
          <button class="${x.fits ? "primary" : "ghost"} sm" data-pick="${x.id}">Choose</button></div>`).join("")}</div>
        <p class="cmp-fine">Ordered by fit, then price. StudentCover earns a commission from partner insurers; it never changes the order. Insurers and the partner channel are simulated in this prototype.</p>`;
      body.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => renderCompare("consent", b.dataset.pick));
    } else if (stage === "consent") {
      $("cmp-title").textContent = "Apply with " + o.insurer;
      $("cmp-sub").textContent = `${o.product} · ${chf(o.monthly)} per month · sent through StudentCover’s partner channel (simulated)`;
      body.innerHTML = `${steps(1)}${o.fits ? "" : `<p class="cmp-warn">${icon("alert")}This offer doesn’t cover damage to your rented flat.</p>`}
        <div class="share">${shareView(L.sent.map(([k, v]) => `${k}: <b>${esc(v)}</b>`), L.kept, o.insurer)}</div>
        <label class="consent"><input type="checkbox" id="cmp-consent"><span>I agree that StudentCover sends these details to ${esc(o.insurer)} to apply for this policy.</span></label>
        <footer id="cmp-foot"><button class="ghost" id="cmp-back">Back to offers</button><button class="primary" id="cmp-send" disabled>Send application</button></footer>`;
      $("cmp-consent").onchange = e => { $("cmp-send").disabled = !e.target.checked; };
      $("cmp-back").onclick = () => renderCompare("list");
      $("cmp-send").onclick = () => {
        $("cmp-consent").disabled = true;
        const prog = ["Checking your answers", "Sending only the " + L.sent.length + " fields you agreed to", o.insurer + " confirms receipt"];
        $("cmp-foot").outerHTML = `<div class="cmp-progress">${prog.map(t => `<div><i></i>${esc(t)}</div>`).join("")}</div>`;
        const rows = body.querySelectorAll(".cmp-progress div");
        rows.forEach((r, i) => { setTimeout(() => r.classList.add("run"), i * 520); setTimeout(() => r.classList.add("ok"), i * 520 + 460); });
        setTimeout(() => {
          st.liab = { id: o.id, insurer: o.insurer, product: o.product, monthly: o.monthly, ref: o.short + "-2026-30417" }; save();
          renderCompare("done", o.id); renderPlan();
          toast(o.short, "Application received by " + o.insurer, "Reference " + st.liab.ref + ". Your policy follows by email.", null);
        }, prog.length * 520 + 350);
      };
    } else {
      $("cmp-title").textContent = "Application sent";
      $("cmp-sub").textContent = o.insurer + " · " + o.product;
      const start = (L.sent.find(([k]) => /start/i.test(k)) || [])[1] || "";
      body.innerHTML = `${steps(3)}<div class="cmp-done"><span class="ok-ic">${icon("check")}</span><h3>${esc(o.insurer)} received your application</h3>
        <p class="muted">You are covered once ${esc(o.insurer)} confirms your policy, not before.</p></div>
        <div class="receipt">
          <div class="rc-head">${logo(o)}<div><b>${esc(o.insurer)} · ${esc(o.product)}</b><small>via StudentCover’s partner channel (simulated)</small></div><span class="pill ok">Received</span></div>
          <dl><div><dt>Reference</dt><dd>${st.liab.ref}</dd></div><div><dt>Premium</dt><dd>${chf(o.monthly)} / month</dd></div><div><dt>Requested start</dt><dd>${esc(start)}</dd></div><div><dt>Shared</dt><dd>${L.sent.length} fields, with your consent</dd></div></dl>
          <ol class="rc-next"><li class="done"><i>✓</i><b>Application received</b><small>Today</small></li><li><i>2</i><b>Policy documents by email</b><small>Usually within two working days</small></li><li><i>3</i><b>You are covered</b><small>From the start date on your policy</small></li></ol>
        </div>
        <footer class="cmp-done-foot"><button class="ghost" data-inbox>Open inbox</button><button class="primary" data-close-cmp>Back to your plan</button></footer>`;
      body.querySelector("[data-close-cmp]").onclick = () => $("dlg-compare").close();
      body.querySelector("[data-inbox]").onclick = () => { $("dlg-compare").close(); $("toast").hidden = true; go("case"); };
    }
  }

  /* ---------- case and chat ---------- */
  function renderCase() {
    $("case-ref").textContent = st.received ? "SVA Zürich · Reference KVG-2026-48213" : "SVA Zürich";
    const pill = $("case-pill");
    const status = st.update ? ["Job change", "warn"] : st.decision ? ["Approved", "ok"] : st.received ? ["Under review", "blue"] : st.sent ? ["Submitted", "blue"] : ["Draft", ""];
    pill.textContent = status[0]; pill.className = "pill " + status[1];
    const items = [
      ["done", "Application prepared", "From your consultation", "28 Sep"],
      [st.sent ? "done" : "next", "Submitted by you", "SVA’s online form, with EHIC and enrolment confirmation", st.sent ? "28 Sep · 14:12" : ""],
      [st.received ? "done" : st.sent ? "now" : "next", "Received by SVA Zürich", st.received ? "Reference KVG-2026-48213" : "Waiting for confirmation", st.received ? "28 Sep · 14:13" : ""],
      [st.decision ? "done" : st.received ? "now" : "next", "Under review", st.decision ? "Reviewed by SVA" : "Your German insurance covers you meanwhile. Nothing to do.", ""],
      [st.decision ? "done" : "next", "Decision", st.decision ? "Exemption approved until 13 Feb 2027" : "SVA decides", st.decision ? "19 Oct" : ""]
    ];
    if (st.update) {
      items.push(["change", "New application prepared", `Student job at ${esc((st.job || parseJob("")).employer)} from ${jobStart(st.job || parseJob("")).replace(/ 20\d\d$/, "")} · contract attached`, st.update.sentAt]);
      items.push(["now", "Check with the TK, then submit", `Does your family insurance continue? Submit to SVA once the job has started (${jobStart(st.job || parseJob("")).replace(/ 20\d\d$/, "")})`, ""]);
    }
    $("timeline").innerHTML = items.map(([c, t, s, time]) => `<li class="tl ${c}"><i>${c === "done" ? "✓" : c === "change" ? "!" : c === "now" ? "●" : ""}</i><div><b>${t}</b><small>${s}</small></div><time>${time}</time></li>`).join("");
    const mails = [];
    if (st.decision) mails.push(["decision", S.decision.subject, "Exemption approved · valid until 13 Feb 2027", st.decisionRead ? "" : "New"]);
    if (st.received) mails.push(["receipt", S.receipt.subject, "SVA confirmed your application · forwarded from your email", ""]);
    if (st.liab) mails.push(["liab", "Application received · " + st.liab.product, st.liab.insurer + " · via the partner channel · reference " + st.liab.ref, "", st.liab.ref.split("-")[0]]);
    $("messages").innerHTML = mails.length ? mails.map(([id, sub, sm, tag, from]) => `<button class="mail ${tag ? "unread" : ""}" data-mail="${id}"><span class="from ${from ? "ins" : ""}" data-brand="${from || ""}">${from || "SVA"}</span><div><b>${sub}</b><small>${sm}</small></div><span class="tag">${tag}</span></button>`).join("") : '<p class="empty">Replies from SVA appear here, explained in plain English.</p>';
    $("messages").querySelectorAll("[data-mail]").forEach(b => b.onclick = () => openLetter(b.dataset.mail));
  }
  function openLetter(id) {
    if (id === "liab") {
      const l = st.liab;
      $("letter-title").textContent = "Application received"; $("letter-sub").textContent = "From " + l.insurer + " · through StudentCover’s partner channel (simulated)";
      $("letter-seg").hidden = true;
      $("letter-body").innerHTML = `<div class="plain">${[l.insurer + " received your application for " + l.product + ".", "Reference " + l.ref + ". CHF " + l.monthly.toFixed(2) + " a month.", "Your policy documents follow by email, usually within two working days.", "You are covered once " + l.insurer + " confirms your policy, not before."].map((t, i) => `<div><i>${i ? i : "✓"}</i>${esc(t)}</div>`).join("")}</div>`;
      $("dlg-letter").showModal(); return;
    }
    $("letter-seg").hidden = false;
    const L = id === "decision" ? S.decision : S.receipt;
    if (id === "decision") { st.decisionRead = true; save(); renderCase(); }
    $("letter-title").textContent = L.subject.split(" · ")[0];
    $("letter-sub").textContent = "From SVA Zürich · " + (id === "decision" ? "19 Oct 2026 · forwarded from your email" : "28 Sep 2026 · forwarded from your email");
    const show = plain => {
      $("lt-orig").setAttribute("aria-pressed", !plain); $("lt-plain").setAttribute("aria-pressed", plain);
      $("letter-body").innerHTML = plain
        ? `<div class="plain">${L.en.map((t, i) => `<div><i>${i ? i : "✓"}</i>${esc(t)}</div>`).join("")}</div>`
        : `<div class="paper"><div class="lh"><b>SVA Zürich</b><span>${id === "decision" ? "Zürich, 19. Oktober 2026" : "Zürich, 28. September 2026"}<br>Referenz KVG-2026-48213</span></div><h3>${L.subject.split(" · ")[1] || L.subject}</h3>${L.de.map(p => `<p>${esc(p)}</p>`).join("")}</div>`;
    };
    $("lt-orig").onclick = () => show(false); $("lt-plain").onclick = () => show(true);
    show(id === "decision" ? false : true);
    $("dlg-letter").showModal();
  }

  const log = $("chat-log");
  function chatBubble(kind, who, html) {
    const d = document.createElement("div"); d.className = "msg " + kind; d.innerHTML = `<small>${who}</small>${html}`;
    log.append(d); log.scrollTop = log.scrollHeight; return d;
  }
  function renderChat() {
    log.innerHTML = "";
    for (const [k, w, h] of st.chat) chatBubble(k, w, h);
    renderChips();
  }
  // No canned suggestions: Nicolas writes his own messages and the adviser reads them.
  function renderChips() { $("chips").innerHTML = ""; }

  // Job details from what Nicolas actually writes; anything missing falls back to a sensible default.
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function parseJob(text, prev) {
    const job = Object.assign({ employer: "UZH", hours: 8, day: 1, month: 11, found: {} }, prev || {});
    const t = text.toLowerCase();
    const h = t.match(/(\d+(?:[.,]\d+)?)\s*(?:h\b|hrs?\b|hours?\b|stunden|std\b|per week|a week)/) || t.match(/(\d+(?:[.,]\d+)?)\s*(?:-|to)\s*\d+\s*(?:h\b|hours?)/);
    if (h) { job.hours = parseFloat(h[1].replace(",", ".")); job.found.hours = true; }
    const mi = MONTHS.findIndex(m => new RegExp("\\b" + m).test(t));
    if (mi >= 0) {
      job.month = mi; job.found.start = true;
      const d = t.match(new RegExp("(\\d{1,2})(?:st|nd|rd|th|\\.)?\\s*(?:of\\s+)?" + MONTHS[mi])) || t.match(new RegExp(MONTHS[mi] + "\\w*\\s+(\\d{1,2})\\b"));
      job.day = d ? +d[1] : 1;
    } else if (/next month/.test(t)) { job.month = 10; job.day = 1; job.found.start = true; }
    else if (/next week/.test(t)) { job.month = 9; job.day = 26; job.found.start = true; }
    if (/\buzh\b|universit/.test(t)) { job.employer = "UZH"; job.found.employer = true; }
    else if (/\beth\b/.test(t)) { job.employer = "ETH Zürich"; job.found.employer = true; }
    else {
      const e = text.match(/\b(?:[Aa]t|[Ff]or|[Ww]ith)\s+(?:the\s+|a\s+)?([A-ZÄÖÜ][\wÄÖÜäöüß&.'-]*(?:\s+(?:of\s+|for\s+)?[A-ZÄÖÜ][\wÄÖÜäöüß&.'-]*){0,3})/);
      if (e && !/^(I|The|A)$/.test(e[1])) { job.employer = e[1]; job.found.employer = true; }
    }
    return job;
  }
  const jobStart = j => `${j.day} ${MONTH_NAMES[j.month]} ${j.month >= 8 ? 2026 : 2027}`;
  const jobHours = j => `${String(j.hours).replace(".0", "")} h/week`;
  function openChat() {
    if (!st.chat.length) st.chat.push(["adv", "Adviser", "Hi Nicolas. I’m following your application with SVA Zürich and I’ll tell you when something happens. Ask me anything about your insurance."]);
    renderChat();
  }
  const reply = (html, delay = 900) => new Promise(r => {
    const t = chatBubble("adv", "Adviser", '<span class="typing"><i></i><i></i><i></i></span>');
    setTimeout(() => { t.remove(); st.chat.push(["adv", "Adviser", html]); chatBubble("adv", "Adviser", html); save(); renderChips(); r(); }, delay);
  });
  const SRC = '<a class="src" href="https://svazurich.ch/unsere-produkte/weitere-produkte/krankenversicherung--kvg-/krankenversicherungspflicht0/krankenversicherungspflicht-wer-hat-anspruch.html" target="_blank" rel="noopener">Source: SVA Zürich ↗</a>';
  async function ask(text) {
    text = text.trim(); if (!text) return;
    st.chat.push(["me", "Nicolas", esc(text)]); chatBubble("me", "Nicolas", esc(text)); save();
    const t = text.toLowerCase();
    if (st.jobStep === 1) { st.job = parseJob(text, st.job); st.jobStep = 2; save(); return reply(`Congratulations! So that’s ${esc(st.job.employer)}, ${jobHours(st.job)}, from ${jobStart(st.job)}. One more question: does your main home stay in Germany, with your L permit for the semester?`); }
    if (st.jobStep === 2) {
      st.jobStep = 3;
      return reply(`That changes things. With paid work in Switzerland, the EHIC exemption no longer applies. Because your main home stays in Germany, you can apply to stay insured there under the <b>neighbouring-country rule</b>. You apply once the job has started, and SVA decides.<br><br><b>Ask the TK first:</b> above €565 a month (€603 in a minijob), family insurance ends and you would need your own cover.<div class="card-in"><b>New application for SVA Zürich · 3 changes</b>I still need your employment contract. Your EHIC, enrolment proof and permit go with it.<button class="primary" data-open-update>Review application</button></div>`, 1300);
    }
    // Case-aware answers: what he chose, what it costs, what is still open.
    if (/price|cost|kestrel|how much|premium|preis|kostet|offer|chose|choose/.test(t)) {
      const off = S.liability.offers, o = st.liab ? off.find(x => x.id === st.liab.id) || off[0] : off[0];
      const ded = (o.cover.find(c => /deductible/i.test(c[0])) || [""])[0].replace("Deductible ", "");
      const yearly = Math.round(o.monthly * 12);
      return reply(st.liab
        ? `You chose <b>${esc(o.insurer)} · ${esc(o.product)}</b> for <b>CHF ${o.monthly.toFixed(2)} a month</b> (CHF ${yearly} a year)${ded ? ", deductible " + ded : ""}. It was the cheapest offer that covers damage to your rented flat.<br><br>Application sent today, reference <b>${esc(st.liab.ref)}</b>. You’re covered once ${esc(o.insurer.split(" ")[0])} confirms the policy, usually within two working days. I’ll tell you here.`
        : `The cheapest offer that covers your shared flat is <b>${esc(o.insurer)} · ${esc(o.product)}</b> at <b>CHF ${o.monthly.toFixed(2)} a month</b>. You haven’t applied yet: open “Compare offers” in your plan.`, 1100);
    }
    if (/what.?s left|left to do|to do|todo|next step|what do i (still )?(need|have)|status|overview|still open|where do i stand/.test(t) && !/job|work/.test(t)) {
      const items = [
        st.decision ? "Health insurance: <b>exemption approved</b> by SVA Zürich." : st.sent ? "Health insurance: application <b>with SVA Zürich</b>, waiting for their decision. The TK covers you meanwhile." : "Health insurance: send your exemption application to SVA Zürich, <b>by 14 Dec 2026</b>.",
        st.liab ? `Flat: ${esc(st.liab.insurer)} application sent, <b>waiting for the policy</b>.` : "Flat: choose liability and household cover in your plan.",
        "Laax ski weekend: rescue is only partly covered. A rescue membership costs about CHF 40 a year.",
        "Residence permit: add it once it arrives."
      ];
      return reply(`Here’s where you stand:<ul class="chat-list">${items.map(i => "<li>" + i + "</li>").join("")}</ul>`, 1100);
    }
    if (/job|work|assistant|arbeit|hiwi|employ|hired|position|tutor/.test(t) && !st.update) {
      st.job = parseJob(text);
      const f = st.job.found;
      if (f.hours && f.start) { st.jobStep = 2; save(); return reply(`Good that you tell me before it starts. ${esc(st.job.employer)}, ${jobHours(st.job)}, from ${jobStart(st.job)}, noted. One more question: does your main home stay in Germany, with your L permit for the semester?`); }
      st.jobStep = 1; save();
      const missing = [!f.employer && "where you’ll work", !f.start && "from when", !f.hours && "how many hours a week"].filter(Boolean);
      return reply(`Good that you tell me before it starts. Tell me ${missing.length > 1 ? missing.slice(0, -1).join(", ") + " and " + missing.slice(-1) : missing[0]}.`);
    }
    if (/valid|until|expire|gilt|how long is|end/.test(t) && st.decision) return reply(`Your exemption is valid from <b>14 Sep 2026 to 13 Feb 2027</b>, the end of your exchange. It holds as long as you stay insured with the TK and don’t work in Switzerland. I’ll remind you on 30 Jan to check your plans.${SRC}`);
    if (/how long|take|when|decide|dauer/.test(t)) return reply(`SVA’s website currently says a review takes about five months. You don’t need to wait for anything: your German insurance covers you meanwhile, and I’ll tell you as soon as SVA replies.${SRC}`);
    if (/extend|longer|stay|verlänger/.test(t)) return reply("If you stay beyond 13 Feb 2027, your exemption ends on that date. Tell me your new end date and I’ll prepare an extension request for SVA. Your UZH confirmation for the next semester is all it needs.");
    if (/accident|unfall/.test(t)) return reply("From 8 hours a week, your employer’s accident insurance covers you at work and in your free time. Below that, only at work. I’ve added it to your plan.");
    if (/insured|covered|meanwhile/.test(t)) return reply(st.job ? "That depends on your income. Ask the TK whether your family insurance continues with the job, before it starts." : "Yes. Your German insurance covers you while SVA reviews your application. Keep your EHIC with you.");
    if (/ski|rescue|travel|laax/.test(t)) return reply("For Laax: your EHIC covers treatment like Swiss basic insurance, but only part of rescue and transport. A rescue membership costs about CHF 40 a year. It’s on your plan.");
    if (/liab|flat|household|haftpflicht|hausrat/.test(t)) return reply(st.liab ? `Your application with ${esc(st.liab.insurer)} is in. You’re covered once they send your policy, usually within two working days.` : "Your parents’ policy may not cover damage to a rented flat in Switzerland. I’ve compared four partner insurers for your flat: open “Compare offers” in your plan.");
    return reply("I can help with your exemption, a new job, longer stays, travel and your flat. What would you like to know?");
  }
  $("chat-form").onsubmit = e => { e.preventDefault(); const v = $("chat-input").value; $("chat-input").value = ""; ask(v); };
  log.addEventListener("click", e => { if (e.target.closest("[data-open-update]") && !st.update) openUpdate(); });

  // update to SVA after a change
  function renderUpdate() {
    const job = st.job || parseJob("");
    const changes = [
      ["briefcase", "Paid work", "None", `Student job at ${esc(job.employer)}`, `${jobHours(job)} · from ${jobStart(job)}`],
      ["home", "Insurance basis", "EHIC exemption", "Exemption, main home in Germany", "Neighbouring-country rule · SVA decides"],
      ["shield", "Accident cover", "Through the TK", job.hours >= 8 ? "Employer’s accident insurance" : "Employer’s insurance at work", job.hours >= 8 ? "At work and in free time, from 8 h/week" : "Free time stays with the TK"]
    ];
    const has = st.docs.contract;
    $("diff").innerHTML =
      `<p class="u-label">What changes <span>${changes.length}</span></p>` +
      `<div class="u-list">${changes.map(([ic, k, before, now, detail]) => `
        <div class="u-row"><span class="u-ic">${icon(ic)}</span>
          <div class="u-body"><small>${k}</small><b>${now}</b><span class="u-detail">${detail}</span></div>
          <div class="u-was"><small>Before</small><s>${before}</s></div></div>`).join("")}</div>` +
      `<div class="u-same">${icon("check")}<span><b>Stays the same:</b> Stay 14 Sep 2026 to 13 Feb 2027 · Main home in Freiburg</span></div>` +
      `<div class="u-same u-ask">${icon("shield")}<span><b>Ask the TK first:</b> does your family insurance continue with this income?</span></div>` +
      `<p class="u-label">Attachments</p>` +
      (has
        ? `<div class="u-file ok"><span class="u-ic">${icon("doc")}</span><div><b>Employment contract</b><small>${esc(st.contractName || S.docs.contract.name)}</small></div><span class="pill ok">${icon("check")}Attached</span></div>`
        : `<div class="u-file"><span class="u-ic">${icon("upload")}</span><div><b>Employment contract</b><small>SVA needs it to assess the new application · PDF or photo</small></div><button class="primary sm" id="up-contract">${icon("upload")}Upload</button></div>`) +
      `<p class="u-also">Also goes with it: EHIC and enrolment confirmation (stored), L permit (add it in SVA’s form)</p>`;
    const b = $("up-contract"); if (b) b.onclick = () => openUpload("contract");
    $("update-send").disabled = !has || !!st.update;
    $("update-note").textContent = has ? `Submit in SVA’s online form once the job has started, from ${jobStart(job)}.` : "Add your contract to prepare the application.";
  }
  function openUpdate() { renderUpdate(); $("dlg-update").showModal(); }
  $("update-send").onclick = () => {
    st.update = { sentAt: "20 Oct · 09:41" }; save(); $("dlg-update").close(); renderCase(); document.body.dataset.updated = "1";
    reply(`Saved. Ask the TK now whether your family insurance continues. I’ll remind you on ${jobStart(st.job || parseJob(""))} to submit the application to SVA.`, 700);
    toast("SC", "Application for SVA Zürich prepared", "Submit it once the job has started.", null);
  };

  /* ---------- documents ---------- */
  function renderDocs() {
    const items = [["EHIC, front and back", S.docs.ehic.name, true], ["Enrolment confirmation", st.enrolName || S.docs.enrol.name, st.docs.enrol], ["Pre-flight sheet for SVA’s form", "PDF · your answers in SVA’s step order", st.consultDone, "sheet"], ["Liability application to " + (st.liab ? st.liab.insurer : ""), st.liab ? "Sent through the partner channel · reference " + st.liab.ref : "", !!st.liab, "liab"], ["Decision letter from SVA Zürich", "Verfügung · German original with English explanation", st.decision, "decision"], ["Employment contract", st.contractName || S.docs.contract.name, st.docs.contract]];
    $("doclib").innerHTML = items.filter(i => i[2]).map(([l, n, , act]) => `<li class="doc"><span class="ic">${icon("doc")}</span><div><b>${l}</b><small>${esc(n)}</small></div>${act ? `<a href="#" class="open" data-doc="${act}">Open</a>` : '<span class="pill ok">Stored</span>'}</li>`).join("");
    $("doclib").querySelectorAll("[data-doc]").forEach(a => a.onclick = e => { e.preventDefault(); if (a.dataset.doc === "sheet") openSheet(); else openLetter(a.dataset.doc); });
  }

  /* ---------- toast and time jump ---------- */
  let toastAction;
  function toast(ic, title, text, action) {
    $("toast-ic").textContent = ic; $("toast-ic").dataset.kind = ic; $("toast-title").textContent = title; $("toast-text").textContent = text;
    $("toast-open").hidden = !action; toastAction = action; $("toast").hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { $("toast").hidden = true; }, 9000);
  }
  $("toast-x").onclick = () => { $("toast").hidden = true; };
  $("toast-open").onclick = () => { $("toast").hidden = true; toastAction?.(); };
  function setToday(animate) {
    const el = $("today"); if (!el) return;
    el.lastChild.textContent = st.decision ? "Zurich · 19 Oct 2026" : "Zurich · 28 Sep 2026";
    if (animate) { el.classList.remove("tick"); void el.offsetWidth; el.classList.add("tick"); }
  }
  function timeJump() {
    if (!st.received || st.decision) return;
    setTimeout(() => {
      st.decision = true; setToday(true); if (st.view !== "case") st.unread++; save();
      if (st.view !== "case") go("case"); else { renderCase(); renderChips(); }
      renderChrome();
      toast("SVA", "Decision from SVA Zürich", "Your exemption is approved until 13 Feb 2027.", () => openLetter("decision"));
      reply("Good news: SVA approved your exemption until 13 Feb 2027. The letter is in German, so I’ve explained it in plain English. I’ve also set a reminder for 30 Jan.", 1200);
    }, 700);
  }

  /* ---------- keyboard for the presenter ---------- */
  document.addEventListener("keyup", e => { if (e.code === "Space" && st.view === "consult" && e.target.closest("button")) e.preventDefault(); });
  document.addEventListener("keydown", e => {
    if (e.target.closest("input,textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector("dialog[open]") && e.key !== "Escape") return;
    if (e.code === "Space" && st.view === "consult") { e.preventDefault(); document.activeElement?.blur?.(); scriptedAnswer(); }
    else if (e.key === "s" || e.key === "S") { if (st.view === "consult") skip(); }
    else if (e.key === "p" || e.key === "P") { if (st.view === "consult") setPaused(!paused); }
    else if (e.key === "t" || e.key === "T") timeJump();
    else if (e.code === "KeyR" && e.shiftKey) resetCase();
    else if (e.key === "?") $("presenter").hidden = !$("presenter").hidden;
    else if (/^[1-5]$/.test(e.key)) go(["consult", "plan", "request", "case", "docs"][+e.key - 1]);
  });

  $("reset-case").onclick = resetCase;

  /* ---------- boot ---------- */
  renderFacts(); setToday();
  if (st.consultDone) {
    renderTranscript();
    $("start-call").hidden = true; setMode("idle", "Consultation complete"); $("call-foot").hidden = true;
  }
  if (st.update) document.body.dataset.updated = "1";
  renderChrome();
  go(st.view || "consult");
  if (window.speechSynthesis) speechSynthesis.getVoices();
})();
