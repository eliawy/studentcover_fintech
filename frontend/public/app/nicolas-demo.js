((root) => {
  function build(reviewAt = Date.now()) {
    return {
      nicolasDemo: true,
      reviewAt,
      work: "No paid work reported",
      existing: "German statutory health insurance",
      trip: 7,
      activities: "No specialist activities reported in this fictional profile",
      priority: "Lowest price",
      draft: "I’m studying in Zurich on exchange and report German statutory cover and no paid work. What proof of enrolment and insurance would you need to assess whether I can keep my existing cover? This is a fictional rehearsal enquiry.",
      history: [
        ["Adviser", "Fictional Nicolas rehearsal. These are sample answers, not a record of Nicolas’s real policies."],
        ["You", "I’m on exchange from Germany. In this sample, I have German statutory health insurance and no paid work."],
        ["Adviser", "Your existing cover is reported, not verified. Before comparing a new policy, check what proof the cantonal office would need. I’ve prepared a draft and marked enrolment proof as missing."]
      ]
    };
  }
  // Rehearsal form values deliberately come from the fictional case, never from a
  // transcript or PII. Build a fresh allowlisted draft for each review.
  function partnerDraft(state) {
    if (state?.nicolasDemo !== true) return null;
    return { recipient: "canton", cover: "foreign-statutory", work: "no", enrolment: "not-ready" };
  }
  const api = { build, partnerDraft };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StudentCoverNicolas = api;
})(typeof window === "object" ? window : globalThis);
