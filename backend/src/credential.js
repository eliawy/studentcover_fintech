// Signed enrolment certificate in the style of SD-JWT (selective disclosure), signed with ECDSA P-256 (ES256).
//
//   <header>.<payload>.<signature>~<disclosure>~<disclosure>~...
//
// Every field of the certificate is a "disclosure" [salt, name, value]. The signed payload only holds the
// SHA-256 hash of each disclosure, so the student can hand over a subset of the disclosures and the recipient
// still verifies them against the issuer's signature without learning the hidden fields.
const { webcrypto: crypto } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ALG = { name: "ECDSA", namedCurve: "P-256" };
const SIGN = { name: "ECDSA", hash: "SHA-256" };
const KID = "studentcover-demo-key-1";
const CLAIMS = ["givenName", "familyName", "dateOfBirth", "institution", "programme", "enrolmentStatus", "studyEnd", "matriculationNumber", "nationality", "homeAddress"];

const b64u = (buf) => Buffer.from(buf).toString("base64url");
const toJson = (obj) => b64u(Buffer.from(JSON.stringify(obj)));
const fromJson = (s) => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));
const sha = async (text) => b64u(await crypto.subtle.digest("SHA-256", Buffer.from(text)));
const serialize = (jwt, discs) => [jwt, ...discs].join("~") + "~";
const parse = (token) => { const p = String(token).split("~"); return { jwt: p[0], discs: p.slice(1).filter(Boolean) }; };

// Load the issuer key pair, or create one on first start. In production the private key would live in an HSM or
// a secrets manager, and only the university's own systems could call issue().
async function loadIssuer(config) {
  let jwks;
  if (fs.existsSync(config.keyFile)) {
    jwks = JSON.parse(fs.readFileSync(config.keyFile, "utf8"));
  } else {
    const pair = await crypto.subtle.generateKey(ALG, true, ["sign", "verify"]);
    jwks = { private: await crypto.subtle.exportKey("jwk", pair.privateKey), public: await crypto.subtle.exportKey("jwk", pair.publicKey) };
    fs.mkdirSync(path.dirname(config.keyFile), { recursive: true });
    fs.writeFileSync(config.keyFile, JSON.stringify(jwks), { mode: 0o600 });
  }
  const privateKey = await crypto.subtle.importKey("jwk", jwks.private, ALG, false, ["sign"]);
  const publicKey = await crypto.subtle.importKey("jwk", jwks.public, ALG, false, ["verify"]);
  const publicJwk = { kty: jwks.public.kty, crv: jwks.public.crv, x: jwks.public.x, y: jwks.public.y };

  async function issue(claims) {
    const discs = [], hashes = [];
    for (const name of CLAIMS) {
      if (claims[name] == null || claims[name] === "") continue;
      const d = toJson([b64u(crypto.getRandomValues(new Uint8Array(16))), name, String(claims[name]).slice(0, 120)]);
      discs.push(d); hashes.push(await sha(d));
    }
    hashes.sort();
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: "ES256", typ: "vc+sd-jwt", kid: KID };
    const payload = { iss: config.issuerName, iat: now, exp: now + 86400 * config.validDays, vct: "enrolment-certificate-demo", _sd_alg: "sha-256", _sd: hashes };
    const input = toJson(header) + "." + toJson(payload);
    const sig = await crypto.subtle.sign(SIGN, privateKey, Buffer.from(input));
    return { token: serialize(input + "." + b64u(sig), discs), expires: payload.exp };
  }

  // What a recipient (SVA, an insurer) does with a presentation it receives.
  async function verify(token) {
    const checks = [];
    try {
      const { jwt, discs } = parse(token);
      const [h, p, s] = jwt.split(".");
      const header = fromJson(h), payload = fromJson(p);
      const known = header.kid === KID;
      checks.push({ ok: known, label: known ? "Issuer key is known to this verifier" : "Issuer key is not known to this verifier" });
      const sigOk = known && await crypto.subtle.verify(SIGN, publicKey, Buffer.from(s, "base64url"), Buffer.from(h + "." + p));
      checks.push({ ok: sigOk, label: sigOk ? "Signature is valid" : "Signature does not match: the certificate was changed" });
      const fresh = payload.exp * 1000 > Date.now();
      checks.push({ ok: fresh, label: fresh ? "Certificate has not expired" : "Certificate has expired" });
      const claims = {};
      let discOk = discs.length <= CLAIMS.length;
      for (const d of discs) {
        if (!discOk || !payload._sd.includes(await sha(d))) { discOk = false; break; }
        const [, name, value] = fromJson(d);
        claims[name] = value;
      }
      checks.push({ ok: discOk, label: discOk ? discs.length + " shared field" + (discs.length === 1 ? "" : "s") + ", each matching the issuer's signed hash" : "A shared field was not signed by the issuer" });
      return { valid: checks.every((c) => c.ok), checks, claims: discOk ? claims : {}, hidden: Math.max(0, payload._sd.length - discs.length), issuer: payload.iss, expires: payload.exp };
    } catch (err) {
      return { valid: false, checks: [{ ok: false, label: "The certificate could not be read" }], claims: {}, hidden: 0, issuer: "", expires: 0 };
    }
  }

  return { issue, verify, publicJwk, kid: KID, name: config.issuerName };
}

module.exports = { loadIssuer, CLAIMS };
