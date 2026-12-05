const { randomUUID } = require("node:crypto");
const { incoming } = require("./partner-inbox");
const { mailbox } = require("../../frontend/public/app/request-packet");

const fields = {
  recipient: new Set(["canton", "insurer", "helsana"]),
  cover: new Set(["foreign-statutory", "foreign-private", "swiss", "unknown"]),
  work: new Set(["no", "switzerland", "abroad", "mixed", "unknown"]),
  enrolment: new Set(["available", "not-ready", "sample-attached"])
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const labels = { canton: "SVA Zürich", insurer: "CSS", helsana: "Helsana" };
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

function createPartnerSandbox({ now = Date.now, delay = 4000 } = {}) {
  const cases = new Map();
  const keys = new Map();
  const reviewers = new Map();
  const expiry = 30 * 60 * 1000;
  function prune() {
    for (const [id, entry] of cases) if (now() - entry.created >= expiry) {
      cases.delete(id); keys.delete(entry.key); reviewers.delete(entry.reviewerKey);
    }
  }
  function view(entry) {
    const { id, recipient, cover, work, enrolment, created } = entry;
    const receipt = new Date(created).toISOString();
    const base = { id, recipient, recipientName: labels[recipient], receipt, mode: "sandbox", confirmsCoverage: false, mailbox: mailbox(entry.key, entry.profile === "nicolas") };
    if (enrolment === "sample-attached") base.attachments = [{ id: "demo-enrolment", verified: false }];
    const submittedFields = { recipient, cover, work, enrolment };
    const events = [{ status: "received", at: receipt }];
    const updateAt = new Date(created + delay).toISOString();
    if (now() - created < delay) return { ...base, events, submittedFields, status: "received", reply: "The demo partner received the enquiry. No coverage or exemption has been granted." };
    const preAttached = recipient === "canton" && enrolment === "sample-attached";
    if (!preAttached) events.push({ status: "action_required", at: updateAt });
    let reply, requestedEvidence, action;
    if (recipient === "canton") {
      if (enrolment === "not-ready") {
        requestedEvidence = "demo-enrolment";
        action = "add_enrolment";
        reply = "Add proof of enrolment before asking for assessment.";
      }
      else if (work === "unknown" || work === "mixed" || work === "switzerland") { action = "clarify_work"; reply = "Clarify where you physically work and on which dates so the office can assess the applicable route."; }
      else if (cover === "foreign-statutory") { action = "verify_statutory"; reply = "Provide evidence of your existing statutory cover and confirm which dates it applies to. The office would review the application separately."; }
      else if (cover === "foreign-private") { action = "verify_private"; reply = "Provide the policy and ask what proof of equivalent Swiss coverage the office requires."; }
      else { action = "confirm_cover"; reply = "Confirm the type of existing cover before requesting an exemption assessment."; }
    } else {
      action = "confirm_quote_dates";
      reply = "Confirm the requested start date and coverage type before requesting a quote. This is not an offer or a policy.";
    }
    const replyMessage = incoming(entry, updateAt, "action_required", action, reply);
    if (entry.evidenceAt || preAttached) {
      const reviewAt = entry.evidenceAt || updateAt;
      events.push({ status: "under_review", at: reviewAt });
      const response = incoming(entry, reviewAt, "under_review", "none", "The sample enrolment proof was received. The demo case is under review. Actual cover and eligibility are not verified.");
      const mail = preAttached ? [response] : [replyMessage, response];
      if (entry.decisionAt) {
        events.push({ status: "decision_available", at: entry.decisionAt });
        const decision = incoming(entry, entry.decisionAt, "decision_available", "none", "Fictional example decision: exemption approved in this classroom demo. This does not confirm real coverage and has no legal effect.");
        return { ...base, events, submittedFields, status: "decision_available", updatedAt: entry.decisionAt, evidence: "demo-enrolment", decision: "sample-exemption-approved", mail: [...mail, decision], reply: decision.extracted.summary };
      }
      return { ...base, events, submittedFields, status: response.extracted.status, updatedAt: reviewAt, evidence: "demo-enrolment", reviewerKey: entry.reviewerKey, mail, reply: response.extracted.summary };
    }
    return { ...base, events, submittedFields, status: replyMessage.extracted.status, updatedAt: updateAt, requestedEvidence, mail: [replyMessage], reply: replyMessage.extracted.summary };
  }
  function reviewerView(entry) {
    const current = view(entry);
    return {
      reference: entry.id.slice(0, 8).toUpperCase(),
      recipientName: labels[entry.recipient],
      status: current.status,
      decisionAvailable: Boolean(entry.decisionAt)
    };
  }
  function reviewerCase(key) {
    prune();
    const entry = cases.get(reviewers.get(key));
    if (!entry || entry.recipient !== "canton") fail(404, "This demo reviewer link is unavailable or expired.");
    return entry;
  }
  return {
    submit(body) {
      prune();
      const allowed = Object.keys(fields);
      if (!body || Array.isArray(body) || typeof body !== "object" ||
          Object.keys(body).length !== allowed.length + 4 ||
          !["student", "nicolas"].includes(body.profile) || body.signature !== "sample" ||
          (body.enrolment === "sample-attached" && body.recipient !== "canton") ||
          body.approved !== true || typeof body.key !== "string" || !uuid.test(body.key) ||
          allowed.some(k => !fields[k].has(body[k]))) {
        fail(400, "Only reviewed sample fields and a sample signature can be sent.");
      }
      const values = Object.fromEntries(allowed.map(k => [k, body[k]]));
      const previous = cases.get(keys.get(body.key));
      if (previous) {
        if (allowed.some(k => values[k] !== previous[k]) || previous.profile !== body.profile) fail(409, "This request was already used. Review a new request.");
        return { duplicate: true, result: view(previous) };
      }
      if (cases.size >= 100) fail(429, "Demo queue is full. Restart the local demo server to clear it.");
      const entry = { ...values, profile: body.profile, key: body.key, id: randomUUID(), reviewerKey: randomUUID(), created: now() };
      cases.set(entry.id, entry); keys.set(entry.key, entry.id);
      if (entry.recipient === "canton") reviewers.set(entry.reviewerKey, entry.id);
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
    review(key) { return reviewerView(reviewerCase(key)); },
    decide(key, body) {
      if (!body || Array.isArray(body) || Object.keys(body).length !== 2 || body.approved !== true || body.decision !== "sample-exemption-approved") {
        fail(400, "Choose and confirm the fictional demo decision.");
      }
      const entry = reviewerCase(key);
      if (!entry.decisionAt && view(entry).status !== "under_review") fail(409, "Wait until this demo case is under review.");
      if (!entry.decisionAt) entry.decisionAt = new Date(now()).toISOString();
      return reviewerView(entry);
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
