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
  const beats = [
    {
      choice: "I have German statutory health insurance and an EHIC.",
      update: ["existing", "German statutory health insurance; EHIC reported"],
      reply: "I’ve noted the German cover and EHIC as reported. They don’t establish a Swiss exemption. Do you expect to do any paid work during the exchange?"
    },
    {
      choice: "I wasn’t planning any paid work.",
      update: ["work", "No paid work reported"],
      reply: "That’s your current plan. Before relying on it, let’s check whether anything might change about your work during the semester."
    },
    {
      choice: "Actually, I might take a paid internship in Zürich.",
      update: ["work", "Possible paid internship in Zürich; work details unconfirmed"],
      reply: "That could change which authority or insurer should assess the case. Where would you physically work, when would it start, and would you keep any job abroad?"
    },
    {
      choice: "In Zürich, starting in October. No other job planned.",
      update: ["work", "Possible paid Zürich internship from October; no other job reported; not confirmed"],
      reply: "I’ve recorded your revised plans, not an eligibility decision. Review your answers and confirm the dates and work arrangement before relying on any exemption."
    }
  ];
  function start() {
    return {
      nicolasDemo: true, rehearsal: true, rehearsalStep: 0, work: "", existing: "", trip: 0, priority: "", draft: "",
      history: [["Adviser", "Scripted Nicolas rehearsal. Your microphone is off. What health cover would you bring to Zürich?"]]
    };
  }
  function advance(state, choice) {
    const beat = beats[state?.rehearsalStep];
    if (!state?.rehearsal || !beat || choice !== beat.choice) return null;
    return { ...beat, step: state.rehearsalStep + 1 };
  }
  function nextChoice(state) { return state?.rehearsal ? beats[state.rehearsalStep]?.choice : undefined; }
  // Rehearsal form values deliberately come from the fictional case, never from a
  // transcript or PII. Build a fresh allowlisted draft for each review.
  function partnerDraft(state) {
    if (state?.nicolasDemo !== true) return null;
    return { recipient: "canton", cover: state.rehearsal && !state.existing ? "unknown" : "foreign-statutory",
      work: state.rehearsal && state.rehearsalStep !== 2 ? "unknown" : "no", enrolment: "not-ready" };
  }
  const api = { build, start, advance, nextChoice, partnerDraft };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StudentCoverNicolas = api;
})(typeof window === "object" ? window : globalThis);
