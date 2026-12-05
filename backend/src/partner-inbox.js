const { mailbox } = require("../../frontend/public/app/request-packet");
const validStatuses = new Set(["action_required", "under_review", "decision_available"]);
const validActions = new Set(["add_enrolment", "clarify_work", "verify_statutory", "verify_private", "confirm_cover", "confirm_quote_dates", "none"]);
function extractReply(message) {
  // This fixture is plain text: no image or OCR is required. Only known exact
  // field lines in the structured header can drive a status in the demo.
  if (typeof message !== "string" || message.length > 3000) return null;
  const match = /^Status: ([a-z_]+)\nNext action: ([a-z_]+)\n\n([^]+)$/.exec(message);
  if (!match || !validStatuses.has(match[1]) || !validActions.has(match[2])) return null;
  if ((match[1] !== "action_required") !== (match[2] === "none")) return null;
  return { status: match[1], action: match[2], summary: match[3].trim() };
}
function incoming(entry, at, status, action, summary) {
  const subjects = { action_required: "More information needed", under_review: "Supporting evidence received", decision_available: "Demo exemption decision available" };
  const senders = { canton: "sva-zurich", insurer: "css", helsana: "helsana" };
  const raw = "Status: " + status + "\nNext action: " + action + "\n\n" + summary;
  return {
    at,
    from: senders[entry.recipient] + "@partners.studentcover.invalid",
    to: mailbox(entry.key, entry.profile === "nicolas"),
    subject: subjects[status],
    raw,
    extracted: extractReply(raw)
  };
}
module.exports = { incoming, extractReply };
