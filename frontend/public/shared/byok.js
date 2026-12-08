// Bring your own OpenAI key. The key is kept in this browser only (session storage by default,
// local storage if the visitor ticks "remember") and is sent only to api.openai.com.
// Nothing here talks to a StudentCover server, so the app also works as static files (GitHub Pages).
window.SCKey = (() => {
  const K = "studentcover.openai.key", M = "studentcover.openai.models";
  const DEFAULTS = { realtime: "gpt-realtime-2.1", chat: "gpt-4.1-mini", voice: "marin" };
  const read = store => { try { return store.getItem(K) || ""; } catch { return ""; } };
  const get = () => read(sessionStorage) || read(localStorage);
  const remembered = () => Boolean(read(localStorage));
  function set(key, remember) {
    clear();
    key = String(key || "").trim();
    if (!key) return;
    try { (remember ? localStorage : sessionStorage).setItem(K, key); } catch {}
    emit();
  }
  function clear() {
    try { sessionStorage.removeItem(K); } catch {}
    try { localStorage.removeItem(K); } catch {}
    emit();
  }
  function models() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(M)) || {}; } catch {}
    return { ...DEFAULTS, ...saved };
  }
  function setModels(next) {
    const clean = {};
    for (const k of Object.keys(DEFAULTS)) if (next[k] && String(next[k]).trim() && String(next[k]).trim() !== DEFAULTS[k]) clean[k] = String(next[k]).trim();
    try { localStorage.setItem(M, JSON.stringify(clean)); } catch {}
    emit();
  }
  const listeners = new Set();
  function emit() { listeners.forEach(f => { try { f(Boolean(get())); } catch {} }); }
  const masked = () => { const k = get(); return k ? k.slice(0, 7) + "…" + k.slice(-4) : ""; };
  return { get, set, clear, has: () => Boolean(get()), remembered, models, setModels, DEFAULTS, masked, onChange: f => listeners.add(f) };
})();

window.SCAI = (() => {
  const API = "https://api.openai.com/v1/";
  function friendly(status, body) {
    const msg = body?.error?.message || "";
    if (status === 401) return "OpenAI rejected the key. Check it in Settings.";
    if (status === 429) return /quota|billing/i.test(msg) ? "The key's OpenAI project has no quota left." : "OpenAI is busy. Try again in a moment.";
    if (status === 404 || /model/i.test(msg)) return "This key cannot use the selected model. Pick another model in Settings." + (msg ? " (" + msg + ")" : "");
    return msg || "OpenAI could not answer (" + status + ").";
  }
  async function call(path, init, timeout = 30000) {
    const key = SCKey.get();
    if (!key) throw Object.assign(new Error("Add your OpenAI API key in Settings first."), { code: "nokey" });
    let r;
    try {
      r = await fetch(API + path, { ...init, headers: { ...(init.headers || {}), Authorization: "Bearer " + key }, signal: AbortSignal.timeout(timeout) });
    } catch (e) {
      throw new Error(e.name === "TimeoutError" ? "OpenAI took too long to answer." : "Could not reach OpenAI. Check your connection.");
    }
    if (!r.ok) { let body = null; try { body = await r.json(); } catch {} throw Object.assign(new Error(friendly(r.status, body)), { status: r.status }); }
    return r;
  }
  // Quick check that the key works, without spending tokens.
  async function test() { await call("models", { method: "GET" }, 15000); return true; }

  // One structured turn through the Responses API. Returns the parsed JSON object.
  async function json({ instructions, input, schema, name = "turn" }) {
    const r = await call("responses", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: SCKey.models().chat, store: false, instructions, input,
        text: { format: { type: "json_schema", name, strict: true, schema } } })
    });
    const data = await r.json();
    const out = data.output?.flatMap(i => i.content || []).find(p => p.type === "output_text");
    if (!out) throw new Error("No reply received from OpenAI.");
    return JSON.parse(out.text);
  }

  // Live voice over WebRTC. The browser mints a short-lived client secret with the visitor's key, then
  // connects with that secret. onEvent receives every server event from the data channel.
  async function voice({ instructions, tools, mic, onEvent, onTrack, onOpen, onClose }) {
    const m = SCKey.models();
    const session = {
      type: "realtime", model: m.realtime, instructions, tools, tool_choice: "auto",
      audio: {
        input: { transcription: { model: "gpt-4o-mini-transcribe" }, turn_detection: { type: "server_vad", interrupt_response: true, create_response: true } },
        output: { voice: m.voice }
      }
    };
    const pc = new RTCPeerConnection();
    pc.ontrack = e => onTrack && onTrack(e.streams[0] || new MediaStream([e.track]));
    mic.getTracks().forEach(t => pc.addTrack(t, mic));
    const dc = pc.createDataChannel("oai-events");
    dc.onopen = () => onOpen && onOpen();
    dc.onclose = () => onClose && onClose();
    dc.onmessage = e => { let ev; try { ev = JSON.parse(e.data); } catch { return; } onEvent && onEvent(ev); };
    await pc.setLocalDescription(await pc.createOffer());
    let answer;
    try {
      const secret = await (await call("realtime/client_secrets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session }) })).json();
      const token = secret.value || secret.client_secret?.value;
      if (!token) throw new Error("No client secret");
      const r = await fetch(API + "realtime/calls", { method: "POST", body: pc.localDescription.sdp, headers: { Authorization: "Bearer " + token, "Content-Type": "application/sdp" } });
      if (!r.ok) { let b = null; try { b = await r.json(); } catch {} throw Object.assign(new Error(friendly(r.status, b)), { status: r.status }); }
      answer = await r.text();
    } catch (e) {
      if (e.status) { pc.close(); throw e; }
      // Fallback: the unified interface, with the session sent alongside the offer.
      const form = new FormData(); form.set("sdp", pc.localDescription.sdp); form.set("session", JSON.stringify(session));
      try { answer = await (await call("realtime/calls", { method: "POST", body: form })).text(); }
      catch (e2) { pc.close(); throw e2; }
    }
    await pc.setRemoteDescription({ type: "answer", sdp: answer });
    const send = obj => { if (dc.readyState === "open") dc.send(JSON.stringify(obj)); };
    const stop = () => { try { dc.close(); } catch {} try { pc.close(); } catch {} };
    return { pc, dc, send, stop };
  }
  return { test, json, voice, call };
})();
