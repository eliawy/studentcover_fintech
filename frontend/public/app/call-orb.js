(() => {
  "use strict";
  const art = document.getElementById("voice-art");
  const label = document.getElementById("voice-label"), hint = document.getElementById("voice-hint");
  const stage = document.getElementById("voice-stage");
  if (!art || !label || !hint || !stage) return;
  const states = {
    ready:["Ready to talk","Your microphone is off."],
    connecting:["Connecting…","Setting up the call."],
    listening:["Your turn","Microphone on. Speak whenever you’re ready."],
    hearing:["Hearing you","The call picked up your voice."],
    thinking:["Preparing a reply","Waiting for the adviser to respond."],
    speaking:["Adviser replying","Still the adviser’s turn, even during a pause."],
    muted:["Microphone muted","The adviser can’t hear you."],
    rehearsal:["Rehearsal playback","Your browser is reading a scripted reply."]
  };
  let mode = "ready", live = false, muted = false, thinking = false, hearing = false, audio, frame = 0, local, remote, lastSpeech = -Infinity, intensity = 0;
  let outputTurn = null, bufferEventsSeen = false;
  function paint(state) {
    if (state === mode) return;
    mode = state;
    art.dataset.mode = state;
    stage.dataset.state = state;
    label.textContent = states[state][0];
    hint.textContent = states[state][1];
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function meter(stream) {
    if (!audio || !stream) return;
    try {
      const source = audio.createMediaStreamSource(stream), analyser = audio.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      // Do not connect this branch to the speakers. The call's audio element plays remote audio.
      return {source, analyser, samples:new Uint8Array(analyser.fftSize)};
    } catch { return undefined; }
  }
  function loudness(input) {
    if (!input) return 0;
    input.analyser.getByteTimeDomainData(input.samples);
    let sum = 0;
    for (const n of input.samples) sum += ((n - 128) / 128) ** 2;
    return Math.sqrt(sum / input.samples.length);
  }
  function tick(now) {
    if (!live) return;
    const far = loudness(remote);
    const near = muted ? 0 : loudness(local);
    if (far > .014) lastSpeech = now;
    // Playback boundaries decide the turn. Loudness only drives motion; the longer fallback covers servers without playback events.
    const adviserSpeaking = outputTurn !== null || now - lastSpeech < (bufferEventsSeen ? 180 : 1600);
    paint(hearing && !muted ? "hearing" : adviserSpeaking ? "speaking" : thinking ? "thinking" : muted ? "muted" : "listening");
    const target = Math.min(1, (hearing && !muted ? near : adviserSpeaking ? far : 0) * 9);
    intensity += (target - intensity) * (target > intensity ? .26 : .10);
    stage.style.setProperty("--voice-level", reduced.matches ? 0 : intensity.toFixed(3));
    frame = requestAnimationFrame(tick);
  }
  function end() {
    live = muted = thinking = hearing = false;
    cancelAnimationFrame(frame);
    stage.style.setProperty("--voice-level", "0");
    intensity = 0;
    lastSpeech = -Infinity;
    local?.source.disconnect();
    remote?.source.disconnect();
    local = remote = undefined;
    outputTurn = null; bufferEventsSeen = false;
    if (audio && audio.state !== "closed") audio.close().catch(() => {});
    audio = undefined;
    paint("ready");
  }
  window.studentCoverOrb = {
    connect() {
      end(); paint("connecting");
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (Audio) try { audio = new Audio(); audio.resume().catch(() => {}); } catch {}
    },
    input(stream) { local?.source.disconnect(); local = meter(stream); },
    output(stream) { remote?.source.disconnect(); remote = meter(stream); },
    playback(type, responseId) {
      if (!live) return;
      bufferEventsSeen = true;
      if (type === "started") { outputTurn = responseId || "active"; return; }
      if (outputTurn && responseId && outputTurn !== responseId && outputTurn !== "active") return;
      outputTurn = null;
      if (type === "cleared") lastSpeech = -Infinity;
    },
    live() { if (live) return; live = true; paint("listening"); frame = requestAnimationFrame(tick); },
    mute(value) { muted = Boolean(value); if (muted) hearing = false; },
    speech(active) { hearing = Boolean(active) && !muted; if (!muted) thinking = !active; },
    think(active) {
      thinking = Boolean(active);
      if (!live && mode !== "connecting" && mode !== "rehearsal") paint(thinking ? "thinking" : "ready");
    },
    rehearsal(active) { if (!live && mode !== "connecting") paint(active ? "rehearsal" : "ready"); },
    end
  };
})();
