(() => {
  "use strict";
  const art = document.getElementById("voice-art");
  const label = document.getElementById("voice-label"), hint = document.getElementById("voice-hint");
  const stage = document.getElementById("voice-stage");
  if (!art || !label || !hint || !stage) return;
  const states = {
    ready:["Ready to talk","Your microphone is off."],
    connecting:["Connecting…","Setting up the call."],
    listening:["Microphone ready","Speak whenever you’re ready."],
    hearing:["Speech detected","I’m listening. Keep going."],
    interrupted:["You have the floor","Your voice interrupted the adviser’s reply."],
    thinking:["Preparing a reply","Waiting for the adviser to respond."],
    speaking:["Adviser replying","Still the adviser’s turn, even during a pause."],
    muted:["Microphone muted","The adviser can’t hear you."],
    rehearsal:["Rehearsal playback","Your browser is reading a scripted reply. Your mic is off."],
    text:["Text mode","Type below. Your microphone is off."],
    practice:["Scripted rehearsal","Choose a sample answer below. Your microphone is off."],
    error:["Voice unavailable","Use chat or try the scripted rehearsal. Your microphone is off."]
  };
  let mode = "ready", live = false, muted = false, thinking = false, hearing = false, audio, frame = 0, local, remote, lastSpeech = -Infinity, intensity = 0;
  const wave = document.getElementById("mic-wave");
  const waveform = wave ? Array.from({length:35}, () => document.createElement("i")) : [];
  if (waveform.length) wave.append(...waveform);
  const levels = waveform.map(() => 0);
  let nowAt = 0, interruptedUntil = -Infinity, lastWaveAt = -Infinity;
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
    nowAt = now;
    const far = loudness(remote);
    const near = muted ? 0 : loudness(local);
    if (far > .014) lastSpeech = now;
    // Playback boundaries decide the turn. Loudness only drives motion; the longer fallback covers servers without playback events.
    const adviserSpeaking = outputTurn !== null || now - lastSpeech < (bufferEventsSeen ? 180 : 1600);
    paint(hearing && !muted ? now < interruptedUntil ? "interrupted" : "hearing" : adviserSpeaking ? "speaking" : thinking ? "thinking" : muted ? "muted" : "listening");
    if (now - lastWaveAt >= 27) {
      lastWaveAt = now;
      paintWave(near);
    }
    const target = Math.min(1, (hearing && !muted ? near : adviserSpeaking ? far : 0) * 9);
    intensity += (target - intensity) * (target > intensity ? .26 : .10);
    stage.style.setProperty("--voice-level", reduced.matches ? 0 : intensity.toFixed(3));
    frame = requestAnimationFrame(tick);
  }
  function paintWave(rms = 0, immediate = false) {
    if (!wave) return;
    const active = !muted && !reduced.matches && rms > .012 && local;
    for (let i = 0; i < waveform.length; i++) {
      let peak = 0;
      if (active) {
        const {samples} = local;
        const start = Math.floor(i * samples.length / waveform.length);
        const end = Math.floor((i + 1) * samples.length / waveform.length);
        for (let j = start; j < end; j++) peak = Math.max(peak, Math.abs(samples[j] - 128) / 128);
      }
      const target = Math.min(.98, Math.max(0, (peak - .012) * 3.4));
      levels[i] = immediate ? 0 : levels[i] + (target - levels[i]) * (target > levels[i] ? .57 : .31);
      waveform[i].style.setProperty("--mic-height", levels[i] < .018 ? "0" : levels[i].toFixed(3));
    }
    wave.dataset.active = String(levels.some(level => level >= .018));
  }
  function end() {
    live = muted = thinking = hearing = false;
    cancelAnimationFrame(frame);
    stage.style.setProperty("--voice-level", "0");
    intensity = 0;
    nowAt = 0; interruptedUntil = lastWaveAt = -Infinity;
    if (wave) wave.hidden = true;
    paintWave(0, true);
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
    live() { if (live) return; live = true; if (wave) wave.hidden = false; paint("listening"); frame = requestAnimationFrame(tick); },
    mute(value) { muted = Boolean(value); if (muted) { hearing = false; interruptedUntil = -Infinity; paintWave(0, true); } },
    speech(active) {
      if (muted) return;
      if (active && !hearing && (outputTurn !== null || nowAt - lastSpeech < (bufferEventsSeen ? 180 : 1600))) interruptedUntil = nowAt + 760;
      if (!active) interruptedUntil = -Infinity;
      hearing = Boolean(active); thinking = !active;
    },
    think(active) {
      thinking = Boolean(active);
      if (!live && mode !== "connecting" && mode !== "rehearsal") paint(thinking ? "thinking" : "ready");
    },
    rehearsal(active) { if (!live && mode !== "connecting") paint(active ? "rehearsal" : "ready"); },
    fallback(state = "error") { if (!live) paint(["text","practice"].includes(state) ? state : "error"); },
    end
  };
})();
