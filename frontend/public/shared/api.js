/* Chooses where certificates are issued and verified.
   - With the StudentCover server running (Docker or `npm start`), issuing and verifying go to /api.
   - Without it (static files, file://), the in-browser demo in credential.js is used, so the prototype still works.
   Choosing which fields to share (subset) and the tamper demo are local operations in both cases. */
(function () {
  let server = false;
  const ready = (async () => {
    if (!/^https?:$/.test(location.protocol)) return;
    try {
      const c = new AbortController(); const t = setTimeout(() => c.abort(), 1500);
      const r = await fetch("/api/health", { signal: c.signal, cache: "no-store" });
      clearTimeout(t);
      server = r.ok && (await r.json()).ok === true;
    } catch (err) { server = false; }
  })();
  const post = async (path, body) => {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error("server answered " + r.status);
    return r.json();
  };
  window.SCAPI = {
    ready,
    get mode() { return server ? "server" : "browser"; },
    async issue(claims) { await ready; return server ? (await post("/api/issue", claims)).token : SC.issue(claims); },
    async verify(token) { await ready; return server ? post("/api/verify", { token }) : SC.verify(token); },
    subset: (token, names) => SC.subset(token, names),
    tamper: (token) => SC.tamper(token)
  };
})();
