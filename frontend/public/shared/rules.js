// StudentCover rule logic shared by the planner, the adviser room (browser) and the adviser chat (server).
// Pure functions only: no DOM, no state. It informs; the authority and the insurer decide.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SCRules = factory();
})(this, function () {
  const FIELDS = {
    school: ["ETH Zurich", "University of Zurich"],
    level: ["Master", "Bachelor", "Exchange", "PhD"],
    home: ["Zurich", "Another canton"],
    policy: ["EU/EFTA/UK state insurance (EHIC or GHIC)", "Private insurance from an EU or non-EU country", "No current cover", "Unsure"],
    work: ["No Swiss employment", "Working in Switzerland", "Unsure"],
  };
  const POLICY = {ehic: FIELDS.policy[0], priv: FIELDS.policy[1], none: FIELDS.policy[2], unsure: FIELDS.policy[3]};
  const ENROL_PROOF = "Proof of enrolment or a copy of your valid student card";
  // [Bundle monthly premium, Separate monthly premium, Separate carrier, description]
  const CATALOGUE = {
    Health: [60, 64, "Campus Health Insurance", "Health benefits subject to official terms"],
    Liability: [8, 6, "Lake Mutual Insurance", "Damage to third-party property"],
    Household: [7, 5, "Lake Mutual Insurance", "Personal belongings at home"],
    Travel: [6, 4, "Transit Travel Insurance", "Trip interruption"],
  };
  const PLANS = {
    Bundle: {name: "Campus Essentials", carrier: "Campus Mutual Insurance", deductible: 200, limit: 5000},
    Plus: {name: "Campus Plus", carrier: "Alpine Union Insurance", deductible: 100, limit: 10000},
    Separate: {name: "By coverage category", deductible: 300, limit: 4000},
  };
  const SOURCES = {
    health: "UZH fact sheet, FOPH and SVA Zurich published requirements",
    costs: "Swiss basic insurance cost sharing (franchise, 10% up to CHF 700, CHF 15 per hospital day)",
    plans: "Fictional StudentCover demo catalogue",
    travel: "Fictional sample travel policy (Maria-Rossi-sample-travel-policy.pdf)",
  };
  const SAMPLE_POLICY = {start: "2028-08-01", end: "2029-07-31", limitDays: 30};
  const FRANCHISES = [300, 500, 1000, 1500, 2000, 2500];

  // Dates (ISO yyyy-mm-dd, UTC)
  function addMonths(isoDate, months) {
    const [year, month, day] = isoDate.split("-").map(Number);
    const end = new Date(Date.UTC(year, month + months, 0));
    end.setUTCDate(Math.min(day, end.getUTCDate()));
    return end.toISOString().slice(0, 10);
  }
  // Started months are billed as full months.
  function billingMonths(arrival, departure) {
    const [startYear, startMonth] = arrival.split("-").map(Number);
    const [endYear, endMonth] = departure.split("-").map(Number);
    const months = (endYear - startYear) * 12 + endMonth - startMonth;
    return months + Number(departure > addMonths(arrival, months));
  }
  function exemptionDeadline(arrival) { return addMonths(arrival, 3); }

  // Health-insurance route against the published requirements (UZH fact sheet, FOPH, SVA Zurich).
  function worksInSwitzerland(p) { return p.work === "Working in Switzerland" || p.level === "PhD"; }
  function healthRoute(profile) {
    const p = profile || {};
    if (p.policy === POLICY.ehic && worksInSwitzerland(p)) return {id: "swiss", title: "You will probably need Swiss health insurance", body: "An EHIC or GHIC exemption is only for students who do not work. SVA counts any paid work, including part-time jobs, internships and doctorates. If you work, you need Swiss health insurance (regular or a package for international students), and your home insurer can refuse to pay claims. Students with an EHIC who live in Germany, Austria, Italy or France may be able to apply for an exemption while working (option right), after the employment contract has started and only for its duration.", docs: []};
    if (p.policy === POLICY.ehic) return {id: "ehic", title: "You may be able to apply for an exemption with your EHIC or GHIC", body: "You are insured by an EU/EFTA/UK state and do not work in Switzerland, so you can apply to the cantonal authority (SVA Zurich in the canton of Zurich) for an exemption from the Swiss obligation. If you later take any paid work, even part-time, the exemption no longer applies.", docs: [ENROL_PROOF, "Copy of your EHIC or GHIC"]};
    if (p.policy === POLICY.priv) return {id: "private", title: "A private foreign policy is rarely accepted", body: "The authority accepts it only if it covers at least the Swiss basic standard with no gaps or restrictions, and your insurer must sign Form A. The UZH fact sheet says approvals are extremely rare and recommends a Swiss package for international students from the start. Travel insurance is not accepted.", docs: [ENROL_PROOF, "Form A, signed and stamped by your insurer", "Copy of your private policy or certificate"], alt: "Alternative: a Swiss package for international students. It also needs an exemption application, with proof of enrolment and a copy of the policy."};
    if (p.policy === POLICY.none) return {id: "none", title: "You need Swiss health insurance", body: "You can choose regular Swiss basic insurance or a cheaper Swiss package for international students. Basic insurance is backdated to the day you entered Switzerland and insurers must accept you without a health check, so waiting does not save premiums. The UZH fact sheet advises waiting until you have arrived and registered with the residents’ registration office, which sends a letter (in German) explaining how to declare your cover.", docs: [], alt: "A package for international students needs an exemption application, with proof of enrolment and a copy of the policy."};
    return {id: "unsure", title: "First find out what cover you have", body: "Check whether you are insured by an EU/EFTA/UK state (EHIC or GHIC) or by a private insurer. Travel insurance does not count as cover while you live here.", docs: []};
  }

  // Readiness check for an exemption pack. checks: {travelOnly, standard: "unknown"|"ok"|"gaps", docs: {[doc]: bool}, hasCertificate}
  function coverCheck(profile, checks) {
    const r = healthRoute(profile), c = checks || {}, docs = c.docs || {};
    const missing = r.docs.filter(d => !docs[d] && !(d === ENROL_PROOF && c.hasCertificate));
    if (c.travelOnly) return {level: "red", tag: "Stop", head: "Travel insurance is not accepted", why: ["Travel insurance does not count as cover while you live in Switzerland."], docsLeft: 0};
    if (r.id === "swiss") return {level: "red", tag: "Stop", head: "An exemption is not available while you work", why: ["SVA counts paid work, including internships and doctorates, so an EHIC or GHIC exemption does not apply.", "Plan Swiss health insurance, or ask SVA about the option right if you live in Germany, Austria, Italy or France."], docsLeft: 0};
    if (r.id === "none" || r.id === "unsure") return {level: "grey", tag: "Info", head: "Nothing to check yet", why: [r.id === "none" ? "You have no current cover. Choose Swiss basic insurance or a package for international students." : "Choose your type of cover in the profile first."], docsLeft: 0};
    if (r.id === "ehic") return missing.length
      ? {level: "amber", tag: "Check", head: "Documents still missing", why: ["Tick each document once you have it."], docsLeft: missing.length}
      : {level: "green", tag: "Ready", head: "Your pack is ready to submit", why: ["Apply online with SVA within three months of arrival. The authority decides."], docsLeft: 0};
    const why = [];
    let level = "amber", head = missing.length ? "Not ready to submit" : "Pack complete, approval still unlikely";
    if (c.standard === "gaps") { level = "red"; head = "Unlikely to be accepted"; why.push("The authority needs cover with no gaps or restrictions compared with Swiss basic insurance."); }
    else if (c.standard !== "ok") why.push("Ask your insurer to confirm in Form A that your cover matches Swiss basic insurance.");
    if (missing.length) why.push("Missing: " + missing.join("; ") + ".");
    why.push("Even with a complete pack, the UZH fact sheet says approvals are extremely rare. A Swiss package for international students is the safer route.");
    return {level, tag: level === "red" ? "Stop" : "Check", head, why, docsLeft: missing.length};
  }

  function packDocs(profile) {
    const r = healthRoute(profile);
    if (r.docs.length) return r.docs;
    if (r.id === "none") return [ENROL_PROOF, "Copy of your Swiss student-package policy"];
    return [];
  }

  const lifeEventHtml = {
    job: ["I start a paid job, internship or part-time work", "<p>An EHIC or GHIC exemption no longer applies once you work, and your home insurer can refuse to pay claims. You need Swiss health insurance (regular or a package for international students).</p><p>Students with an EHIC who live in Germany, Austria, Italy or France may apply for an exemption while working (option right). Apply to SVA after the contract has started. It lasts only for the employment, and you need a new application for study only when it ends.</p>"],
    phd: ["I start a doctorate", "<p>SVA counts doctorates as gainful employment, so an EHIC exemption is not available. Plan Swiss insurance, or ask SVA about the option right if you live in Germany, Austria, Italy or France.</p>"],
    canton: ["I move to another canton", "<p>The procedure may differ outside the city of Zurich. Ask the municipality when you register, or the cantonal authority of the canton where you live. The Federal Office of Public Health does not handle individual requests.</p>"],
    refused: ["My exemption was refused", "<p>React immediately. Take out regular Swiss insurance or a package for international students. Basic insurance is backdated to the day you entered Switzerland and insurers must accept you without a health check, so you do not lose cover while you decide.</p>"],
    expiring: ["My exemption is about to expire", "<p>An exemption lasts three years and can be extended by another three. After that, Swiss insurance is mandatory. Check the dates in your decision letter and plan the extension in time.</p>"],
    extend: ["I extend my stay", "<p>Check that the dates in your exemption decision and in your policy or EHIC still cover your new stay, and plan for the three-year limit on exemptions.</p>"],
  };
  const LIFE_EVENTS = {};
  for (const [id, [title, html]] of Object.entries(lifeEventHtml))
    LIFE_EVENTS[id] = {title, html, text: html.replace(/<\/p><p>/g, " ").replace(/<[^>]+>/g, "")};

  // Out-of-pocket costs under Swiss basic insurance for one treatment case, per franchise level.
  function simulateCosts({cost, days, under25}) {
    const c = Math.max(0, Number(cost) || 0), d = Math.max(0, Number(days) || 0);
    const hospital = under25 ? 0 : 15 * d;
    const rows = FRANCHISES.map(f => {
      const share = Math.min(Math.max(c - f, 0) * 0.1, 700);
      return {franchise: f, yourCost: Math.round(Math.min(c, f) + share + hospital), worstCase: f + 700 + hospital};
    });
    return {cost: c, hospital, rows};
  }

  // Fictional plan catalogue: three routes over the same basket of needs.
  function carrier(route, category) { return PLANS[route].carrier || CATALOGUE[category][2]; }
  function premium(route, category) {
    if (route === "Plus") return CATALOGUE[category][0] + 3;
    return CATALOGUE[category][route === "Bundle" ? 0 : 1];
  }
  function providers(route, needs) { return [...new Set(needs.map(k => carrier(route, k)))]; }
  function monthly(route, needs) { return needs.reduce((sum, k) => sum + premium(route, k), 0); }
  // One CHF 5 service fee per started semester unless this is a supplement to an existing request.
  function stayCost(route, needs, arrival, departure, supplement) {
    const months = billingMonths(arrival, departure);
    return monthly(route, needs) * months + (supplement ? 0 : 5 * Math.ceil(months / 6));
  }
  function comparePlans({needs, priority, budget, arrival, departure, supplement}) {
    const list = (needs || []).filter(k => Object.hasOwn(CATALOGUE, k));
    const routes = Object.keys(PLANS);
    const score = route => priority === "contact" ? providers(route, list).length
      : priority === "deductible" ? PLANS[route].deductible : monthly(route, list);
    const stay = route => stayCost(route, list, arrival, departure, supplement);
    const withinBudget = routes.filter(route => !budget || stay(route) <= Number(budget));
    const order = [...(withinBudget.length ? withinBudget : routes)].sort((a, b) => score(a) - score(b) || monthly(a, list) - monthly(b, list));
    const best = order[0];
    const contacts = providers(best, list).length;
    const reason = priority === "contact"
      ? `${contacts} insurer contact for the selected cover. Among plans with that few contacts, this has the lowest premium.`
      : priority === "deductible"
        ? `CHF ${PLANS[best].deductible} per optional-cover claim, the lowest deductible among the plans considered. The premium is CHF ${monthly(best, list)} per month.`
        : `CHF ${monthly(best, list)} per month, the lowest premium among the plans considered. You would deal with ${contacts} insurer${contacts === 1 ? "" : "s"}.`;
    const ranked = order.map(route => ({route, name: PLANS[route].name, monthly: monthly(route, list), stay: stay(route), providers: providers(route, list), deductible: PLANS[route].deductible}));
    return {best, ranked, reason, withinBudget: withinBudget.length > 0, months: billingMonths(arrival, departure)};
  }

  // Fictional sample travel policy: European leisure trips up to 30 days, 1 Aug 2028 – 31 Jul 2029.
  function tripCheck(days, arrival, departure) {
    const n = Number(days);
    const inPeriod = !arrival || !departure || (arrival >= SAMPLE_POLICY.start && departure <= SAMPLE_POLICY.end && arrival < departure);
    const fits = n > 0 && n <= SAMPLE_POLICY.limitDays && inPeriod;
    const text = n + " days " + (n > SAMPLE_POLICY.limitDays
      ? "exceeds the sample policy’s 30-day trip limit. Ask about additional travel cover."
      : "fits the sample policy’s 30-day duration limit. Dates, destination and other terms still matter.")
      + (inPeriod ? "" : " Your stay is not fully inside the policy period (1 Aug 2028 to 31 Jul 2029).");
    return {fits, text, terms: "Eligible European leisure trips up to 30 days, policy period 1 Aug 2028 to 31 Jul 2029. Up to CHF 2,000 of unused prepaid costs for eligible illness or injury. Relocation and routine care excluded. A trip within the limit still needs other conditions checked."};
  }

  return {FIELDS, POLICY, ENROL_PROOF, CATALOGUE, PLANS, SOURCES, SAMPLE_POLICY, FRANCHISES, LIFE_EVENTS,
    addMonths, billingMonths, exemptionDeadline, worksInSwitzerland, healthRoute, coverCheck, packDocs,
    simulateCosts, carrier, premium, providers, monthly, stayCost, comparePlans, tripCheck};
});
