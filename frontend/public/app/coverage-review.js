(function(root,factory){
  const review = factory();
  if(typeof module === "object" && module.exports) module.exports = review;
  else root.StudentCoverReview = review;
})(typeof window !== "undefined" ? window : globalThis, function(){
  "use strict";
  const sample = "Maria-Rossi-sample-travel-policy.pdf";
  const fields = ["work","trip","priority","activities","existing","draft"];
  const text = value => typeof value === "string" ? value.trim() : "";
  function tripDays(value){
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= 999 ? n : 0;
  }
  function build(state = {}){
    const work = text(state.work), days = tripDays(state.trip), existing = text(state.existing);
    const activity = text(state.activities), preference = text(state.priority), draft = text(state.draft);
    const reported = [];
    if(existing) reported.push({label:"Existing insurance",detail:existing});
    if(work) reported.push({label:"Employment",detail:work});
    if(days) reported.push({label:"Longest leisure trip",detail:days + (days === 1 ? " day" : " days")});
    if(activity) reported.push({label:"Activities",detail:activity});
    if(preference) reported.push({label:"Comparison preference",detail:preference});
    const checks = [];
    if(days > 30) checks.push({label:"Trip exceeds the sample limit",detail:`${days} days exceeds the fictional policy’s 30-day limit. Check the actual policy wording before relying on it.`,source:sample});
    else if(days) checks.push({label:"Trip meets the sample duration limit only",detail:`${days} days is within 30 days. Check dates, destination, activities and exclusions separately.`,source:sample});
    else checks.push({label:"Trip length not recorded",detail:"Add the longest planned leisure trip before checking it against the sample.",source:sample});
    checks.push({label:existing ? "Verify reported policies" : "Existing policies not recorded",detail:existing ? "Check the schedules, dates and exclusions. A conversation is not evidence of cover." : "List the policies you already have before comparing new cover."});
    if(work) checks.push({label:"Check employment implications",detail:"If work may affect health cover, confirm locations and dates with the appropriate authority or insurer. The adviser does not decide eligibility."});
    if(activity) checks.push({label:"Check activity-specific exclusions",detail:"Review the actual policy wording for the activities reported."});
    const next = [];
    if(draft) next.push({label:"Review your enquiry draft",detail:"Edit it in the plan panel before deciding whether to send it yourself. Nothing has been sent."});
    if(!existing) next.push({label:"Add your existing cover",detail:"Return to the chat with the type of policy and what the document says. Use fictional details for this demo."});
    if(!preference) next.push({label:"Choose a comparison preference",detail:"Tell the adviser whether price or deductible matters more."});
    else next.push({label:"Revisit your comparison",detail:"Use the planner to compare fictional quotes. The preference carries over when the adviser was opened from the planner."});
    if(!draft) next.push({label:"Draft one question",detail:"Ask the adviser to prepare an enquiry for the most important unresolved point. Review it before using it."});
    const prompts = [
      existing ? ["Review reported cover","What existing insurance did I report? Separate what I told you from what the policy would need to confirm."] : ["Add existing insurance","I already have "],
      days > 30 ? ["Check the trip limit","Does the sample policy’s 30-day limit fit my planned trip? What else would I need to check?"] : ["Check an activity","What should I check before assuming skiing is covered?"],
      draft ? ["Revise the draft","Revise my enquiry to distinguish the facts I reported from the questions I need answered."] : ["Draft an enquiry","Draft my enquiry"]
    ];
    const primary = draft
      ? {label:"Review your enquiry", detail:"Check the draft before deciding whether to send it.", action:"Open draft"}
      : work && /ital(?:y|ian)|milan|multiple countr|cross.border|foreign|abroad/i.test(work)
        ? {label:"Confirm which country covers you", detail:"You reported work that may affect your health cover. Confirm the applicable rules before choosing a policy.", action:"Draft a question", prompt:"Draft my enquiry"}
        : days > 30
          ? {label:"Check the travel limit", detail:days + " days is longer than the sample policy’s 30-day limit.", action:"Ask about the trip", prompt:prompts[1][1]}
          : !existing
            ? {label:"Add any insurance you already have", detail:"Start with your existing policies before comparing new ones.", action:"Add existing cover", prompt:prompts[0][1]}
            : {label:"Check what your policy covers", detail:"Confirm the dates and exclusions in your policy documents.", action:"Ask what to check", prompt:prompts[0][1]};
    return {reported,checks,next,prompts,primary};
  }
  function exportText(review){
    return ["StudentCover · Coverage review","Classroom example. No coverage was verified and nothing was sent.",
      ...[["Reported during the discussion",review.reported],["Still to check",review.checks],["Next steps",review.next]]
        .flatMap(([heading,rows])=>["",heading,...(rows.length ? rows.map(r=>"- "+r.label+": "+r.detail) : ["- Nothing recorded yet."] )])
    ].join("\n") + "\n";
  }
  return {build,exportText,fields};
});
