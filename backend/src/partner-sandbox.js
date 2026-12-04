const { randomUUID } = require("node:crypto");

const fields = {
  recipient: new Set(["canton", "insurer"]),
  cover: new Set(["foreign-statutory", "foreign-private", "swiss", "unknown"]),
  work: new Set(["no", "switzerland", "abroad", "mixed", "unknown"]),
  enrolment: new Set(["available", "not-ready"])
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const labels = { canton: "Demo cantonal office", insurer: "Demo insurer" };
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

function createPartnerSandbox({ now = Date.now, delay = 4000 } = {}) {
  const cases = new Map();
  const keys = new Map();
  const expiry = 30 * 60 * 1000;
  function prune() {
    for (const [id, entry] of cases) if (now() - entry.created >= expiry) {
      cases.delete(id); keys.delete(entry.key);
    }
  }
  function view(entry) {
    const { id, recipient, cover, work, enrolment, created } = entry;
    const receipt = new Date(created).toISOString();
    const base = { id, recipient, recipientName: labels[recipient], receipt, mode: "sandbox", confirmsCoverage: false };
    const submittedFields = { recipient, cover, work, enrolment };
    const events = [{ status: "received", at: receipt }];
    const updateAt = new Date(created + delay).toISOString();
    if (now() - created < delay) return { ...base, events, submittedFields, status: "received", reply: "The demo partner received the enquiry. No coverage or exemption has been granted." };
    events.push({ status: "action_required", at: updateAt });
    let reply, requestedEvidence;
    if (recipient === "canton") {
      if (enrolment === "not-ready") {
        requestedEvidence = "demo-enrolment";
        reply = "Add proof of enrolment before asking for assessment.";
      }
      else if (work === "unknown" || work === "mixed" || work === "switzerland") reply = "Clarify where you physically work and on which dates so the office can assess the applicable route.";
      else if (cover === "foreign-statutory") reply = "Provide evidence of your existing statutory cover and confirm which dates it applies to. The office would review the application separately.";
      else if (cover === "foreign-private") reply = "Provide the policy and ask what proof of equivalent Swiss coverage the office requires.";
      else reply = "Confirm the type of existing cover before requesting an exemption assessment.";
    } else {
      reply = "Confirm the requested start date and coverage type before requesting a quote. This is not an offer or a policy.";
    }
    if (entry.evidenceAt) {
      events.push({ status: "under_review", at: entry.evidenceAt });
      return { ...base, events, submittedFields, status: "under_review", updatedAt: entry.evidenceAt, evidence: "demo-enrolment", reply: "The demo partner has your sample enrolment marker. The enquiry is under review. No decision has been made." };
    }
    return { ...base, events, submittedFields, status: "action_required", updatedAt: updateAt, requestedEvidence, reply };
  }
  return {
    submit(body) {
      prune();
      const allowed = Object.keys(fields);
      if (!body || Array.isArray(body) || typeof body !== "object" ||
          Object.keys(body).length !== allowed.length + 2 ||
          body.approved !== true || typeof body.key !== "string" || !uuid.test(body.key) ||
          allowed.some(k => !fields[k].has(body[k]))) {
        fail(400, "Only the reviewed sample fields and explicit approval can be sent.");
      }
      const values = Object.fromEntries(allowed.map(k => [k, body[k]]));
      const previous = cases.get(keys.get(body.key));
      if (previous) {
        if (allowed.some(k => values[k] !== previous[k])) fail(409, "This request was already used. Review a new request.");
        return { duplicate: true, result: view(previous) };
      }
      if (cases.size >= 100) fail(429, "Demo queue is full. Restart the local demo server to clear it.");
      const entry = { ...values, key: body.key, id: randomUUID(), created: now() };
      cases.set(entry.id, entry); keys.set(entry.key, entry.id);
      return { duplicate: false, result: view(entry) };
    },
    addEvidence(id, body) {
      prune();
      if (!body || Array.isArray(body) || Object.keys(body).length !== 2 ||
          body.approved !== true || body.evidence !== "demo-enrolment") fail(400, "Only the approved sample enrolment marker is accepted.");
      const entry = cases.get(id);
      if (!entry) fail(404, "Demo receipt expired or server restarted. You can review a new request.");
      if (entry.evidenceAt) return view(entry);
      if (view(entry).requestedEvidence !== body.evidence) fail(409, "The demo partner has not requested that evidence.");
      entry.evidenceAt = new Date(now()).toISOString();
      return view(entry);
    },
    read(id) {
      prune();
      const entry = cases.get(id);
      if (!entry) fail(404, "Demo receipt expired or server restarted. You can review a new request.");
      return view(entry);
    }
  };
}
module.exports = { createPartnerSandbox };
