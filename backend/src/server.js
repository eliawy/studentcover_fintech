// Minimal HTTP API (no framework, no dependencies). Optionally serves the frontend files for use without Docker.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const config = require("./config");
const { startCall, followUp } = require("./adviser");
const { loadIssuer } = require("./credential");
const { createPartnerSandbox } = require("./partner-sandbox");

const json = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
};
async function readJson(req) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > 20000) throw Object.assign(new Error("body too large"), { status: 413 }); chunks.push(c); }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch (err) { throw Object.assign(new Error("invalid JSON"), { status: 400 }); }
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".pdf": "application/pdf", ".svg": "image/svg+xml", ".mp3": "audio/mpeg" };
function serveStatic(req, res) {
  const root = path.resolve(config.staticDir);
  let rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.resolve(root, "." + rel);
  if (file !== root && !file.startsWith(root + path.sep)) return json(res, 403, { error: "forbidden" });
  fs.readFile(file, (err, data) => {
    if (err) return json(res, 404, { error: "not found" });
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Content-Length": data.length });
    res.end(req.method === "HEAD" ? undefined : data);
  });
}

async function createServer() {
  const issuer = await loadIssuer(config);
  const sandbox = createPartnerSandbox();
  return http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    const handle = async () => {
      if (!url.pathname.startsWith("/api/")) {
        if (config.staticDir && (req.method === "GET" || req.method === "HEAD")) return serveStatic(req, res);
        return json(res, 404, { error: "not found" });
      }
      if (url.pathname === "/api/partner-sandbox" || url.pathname.startsWith("/api/partner-sandbox/")) {
        const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)
          && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || "");
        if (!local || (req.headers.origin && req.headers.origin !== "http://" + req.headers.host)) {
          return json(res, 403, { error: "Local demo only." });
        }
        const reviewerKey = /^\/api\/partner-sandbox\/reviewer\/([0-9a-f-]{36})$/.exec(url.pathname)?.[1];
        if (req.method === "GET" && reviewerKey) return json(res, 200, sandbox.review(reviewerKey));
        if (req.method === "POST") {
          if (req.headers.origin !== "http://" + req.headers.host || !/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "")) {
            return json(res, 403, { error: "Local origin and JSON are required." });
          }
          if (reviewerKey) return json(res, 200, sandbox.decide(reviewerKey, await readJson(req)));
          if (url.pathname === "/api/partner-sandbox") {
            const { duplicate, result } = sandbox.submit(await readJson(req));
            return json(res, duplicate ? 200 : 201, result);
          }
          const evidenceCase = /^\/api\/partner-sandbox\/([0-9a-f-]{36})\/evidence$/.exec(url.pathname)?.[1];
          if (evidenceCase) return json(res, 200, sandbox.addEvidence(evidenceCase, await readJson(req)));
        }
        const id = /^\/api\/partner-sandbox\/([0-9a-f-]{36})$/.exec(url.pathname)?.[1];
        if (req.method === "GET" && id) return json(res, 200, sandbox.read(id));
        return json(res, 404, { error: "not found" });
      }
      if (req.method === "GET" && url.pathname === "/api/health") return json(res, 200, { ok: true, issuer: { name: issuer.name, kid: issuer.kid } });
      if (req.method === "GET" && url.pathname === "/api/issuer") return json(res, 200, { name: issuer.name, kid: issuer.kid, jwk: issuer.publicJwk });
      if (["/api/adviser", "/api/adviser/chat"].includes(url.pathname)) {
        // This paid voice route is for a presenter running the app on their own computer.
        const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)
          && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || "");
        const enabled = Boolean(local && process.env.OPENAI_API_KEY);
        if (req.method === "GET") return json(res, 200, { enabled });
        if (req.method !== "POST" || !enabled) return json(res, 403, {error:"Voice unavailable"});
        if (req.headers.origin !== "http://" + req.headers.host) return json(res, 403, {error:"Local origin required"});
        const body = await readJson(req);
        if (url.pathname.endsWith("/chat")) return json(res, 200, await followUp(body));
        const answer = await startCall(body);
        res.writeHead(200, {"Content-Type":"application/sdp","Cache-Control":"no-store"});
        return res.end(answer);
      }
      // DEMO: stands in for the university's enrolment system. In production this call is made by the
      // university after it authenticates the student, never directly from a browser.
      if (req.method === "POST" && url.pathname === "/api/issue") {
        const body = await readJson(req);
        if (!body.givenName || !body.familyName) return json(res, 400, { error: "givenName and familyName are required" });
        return json(res, 201, await issuer.issue(body));
      }
      // DEMO: stands in for the recipient's own verifier (SVA, an insurer).
      if (req.method === "POST" && url.pathname === "/api/verify") {
        const body = await readJson(req);
        if (typeof body.token !== "string" || body.token.length > 12000) return json(res, 400, { error: "token is required" });
        return json(res, 200, await issuer.verify(body.token));
      }
      return json(res, 404, { error: "not found" });
    };
    handle().catch((err) => {
      const status = err.status || 500;
      if (status >= 500) console.error(req.method, req.url, err);
      json(res, status, { error: status >= 500 && !err.providerFailure ? "Request failed. Please try again." : err.message });
    });
  });
}

if (require.main === module) {
  createServer().then((s) => s.listen(config.port, () => console.log(`backend on :${config.port}${config.staticDir ? " · serving " + config.staticDir : ""}`)));
}
module.exports = { createServer };
