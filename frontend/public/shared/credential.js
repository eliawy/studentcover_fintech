/* Demo verifiable credential in the style of SD-JWT VC (selective disclosure) for the StudentCover prototype.
   The cryptography is real (ECDSA P-256 through the browser's Web Crypto API), but the keys below are DEMO KEYS
   that are published here on purpose. A production system would have the university issue the credential after
   authenticating the student. This copy is only the offline fallback; the backend normally signs. */
(function () {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64u = {
    enc(bytes) { let s = ""; new Uint8Array(bytes).forEach(b => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); },
    dec(str) { const s = atob(str.replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(s, c => c.charCodeAt(0)); }
  };
  const toJson = obj => b64u.enc(enc.encode(JSON.stringify(obj)));
  const fromJson = str => JSON.parse(dec.decode(b64u.dec(str)));
  const ALG = { name: "ECDSA", namedCurve: "P-256" };
  const SIGN = { name: "ECDSA", hash: "SHA-256" };
  const DEMO_PRIVATE_JWK = {"kty": "EC", "crv": "P-256", "x": "k6e8oU83NWFe9vrsEm4P-36_N7LDM7czZ0Ajv3Y-o7w", "y": "Y6pZWt6GEIo6_hR7AVq4veC46c_lR5CAu3eamOziqRo", "d": "YhkTc_lHpFkJyDwPXYweWWTGiJMdWzbLK3b07bbAhxM"};
  const REGISTRY = { "demo-key-1": { name: "Fictional demo issuer (not a real university)", jwk: {"kty": "EC", "crv": "P-256", "x": "k6e8oU83NWFe9vrsEm4P-36_N7LDM7czZ0Ajv3Y-o7w", "y": "Y6pZWt6GEIo6_hR7AVq4veC46c_lR5CAu3eamOziqRo"} } };
  const sha = async text => b64u.enc(await crypto.subtle.digest("SHA-256", enc.encode(text)));
  const serialize = (jwt, discs) => [jwt, ...discs].join("~") + "~";
  const parse = token => { const parts = String(token).split("~"); return { jwt: parts[0], discs: parts.slice(1).filter(Boolean) }; };

  // Issue: every claim becomes a salted hash inside the signed payload; the student keeps the readable "disclosures".
  async function issue(claims, validDays) {
    const discs = [], hashes = [];
    for (const [name, value] of Object.entries(claims)) {
      const salt = b64u.enc(crypto.getRandomValues(new Uint8Array(16)));
      const d = toJson([salt, name, value]);
      discs.push(d);
      hashes.push(await sha(d));
    }
    hashes.sort();
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: "ES256", typ: "vc+sd-jwt", kid: "demo-key-1" };
    const payload = { iss: REGISTRY["demo-key-1"].name, iat: now, exp: now + 86400 * (validDays || 30), vct: "enrolment-certificate-demo", _sd_alg: "sha-256", _sd: hashes };
    const input = toJson(header) + "." + toJson(payload);
    const key = await crypto.subtle.importKey("jwk", DEMO_PRIVATE_JWK, ALG, false, ["sign"]);
    const sig = await crypto.subtle.sign(SIGN, key, enc.encode(input));
    return serialize(input + "." + b64u.enc(sig), discs);
  }

  // Present: keep the signed part and only the disclosures the student chooses.
  function subset(token, names) {
    const { jwt, discs } = parse(token);
    return serialize(jwt, discs.filter(d => names.includes(fromJson(d)[1])));
  }

  // Verify like a recipient would: issuer known, signature valid, not expired, every disclosure matches a signed hash.
  async function verify(token) {
    const checks = [];
    try {
      const { jwt, discs } = parse(token);
      const [h, p, s] = jwt.split(".");
      const header = fromJson(h), payload = fromJson(p);
      const reg = REGISTRY[header.kid];
      checks.push({ ok: !!reg, label: reg ? "Issuer is in the demo trust registry" : "Issuer is not in the trust registry" });
      let sigOk = false;
      if (reg) {
        const key = await crypto.subtle.importKey("jwk", reg.jwk, ALG, false, ["verify"]);
        sigOk = await crypto.subtle.verify(SIGN, key, b64u.dec(s), enc.encode(h + "." + p));
      }
      checks.push({ ok: sigOk, label: sigOk ? "Signature is valid" : "Signature does not match: the certificate was changed" });
      const fresh = payload.exp * 1000 > Date.now();
      checks.push({ ok: fresh, label: fresh ? "Certificate has not expired" : "Certificate has expired" });
      const claims = {};
      let discOk = true;
      for (const d of discs) {
        if (!payload._sd.includes(await sha(d))) { discOk = false; break; }
        const [, name, value] = fromJson(d);
        claims[name] = value;
      }
      checks.push({ ok: discOk, label: discOk ? discs.length + " shared field" + (discs.length === 1 ? "" : "s") + ", each matching the issuer's signed hash" : "A shared field was not signed by the issuer" });
      return { valid: checks.every(c => c.ok), checks, claims: discOk ? claims : {}, hidden: Math.max(0, payload._sd.length - discs.length), issuer: payload.iss, expires: payload.exp };
    } catch (err) {
      return { valid: false, checks: [{ ok: false, label: "The certificate could not be read" }], claims: {}, hidden: 0, issuer: "", expires: 0 };
    }
  }

  // Demo of an attack: extend the validity inside the signed payload without the issuer's key.
  function tamper(token) {
    const { jwt, discs } = parse(token);
    const [h, p, s] = jwt.split(".");
    const payload = fromJson(p);
    payload.exp += 86400 * 365;
    return serialize(h + "." + toJson(payload) + "." + s, discs);
  }

  window.SC = { issue, subset, verify, tamper, parse };
})();
