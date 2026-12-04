// The adviser's case and tools, shared by both transports: the Realtime voice call runs them in the browser,
// the follow-up chat runs them on the server. Every rule, deadline, price or policy term the adviser states
// must come from one of these tool outputs. runTool never throws and never mutates the case it is given.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./rules.js"));
  else root.SCTools = factory(root.SCRules);
})(this, function (R) {
  const PRIORITIES = ["Lowest price", "Lower deductible", "Fewest insurer contacts"];
  const PRIORITY_KEYS = {"Lowest price": "price", "Lower deductible": "deductible", "Fewest insurer contacts": "contact"};
  const CASE_FIELDS = ["name", "policy", "work", "level", "home", "arrival", "departure", "workNote", "trip", "needs", "priority", "activities", "existing", "draft"];
  const ENUMS = {policy: R.FIELDS.policy, work: R.FIELDS.work, level: R.FIELDS.level, home: R.FIELDS.home, priority: PRIORITIES};
  const TEXT_LIMIT = 600, DRAFT_LIMIT = 2000;

  function blankCase() {
    return {version: 2, name: "", policy: "", work: "", level: "", home: "", arrival: "", departure: "", workNote: "",
      trip: 0, needs: [], priority: "", activities: "", existing: "", draft: "", done: {}, history: []};
  }
  const clone = c => JSON.parse(JSON.stringify(c));
  const isObject = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const str = (v, max = TEXT_LIMIT) => typeof v === "string" ? v.slice(0, max) : "";
  // Tool results shown as cards under the message that used them. Snapshots, kept on the last CARD_KEEP entries only.
  const CARD_TOOLS = ["health_route", "cover_check", "life_event", "trip_check", "compare_offers", "simulate_costs", "exemption_pack", "open_items"];
  const CARD_KEEP = 40, CARDS_PER_ENTRY = 6, CARD_SIZE = 4000;
  function cleanCards(cards) {
    if (!Array.isArray(cards)) return [];
    return cards.filter(k => isObject(k) && CARD_TOOLS.includes(k.tool) && isObject(k.output) && JSON.stringify(k).length < CARD_SIZE)
      .slice(0, CARDS_PER_ENTRY)
      .map(k => ({tool: k.tool, output: k.output, ...(typeof k.source === "string" ? {source: k.source} : {}), ...(k.welcome === true ? {welcome: true} : {})}));
  }
  function cleanHistory(h) {
    if (!Array.isArray(h)) return [];
    const list = h.filter(x => Array.isArray(x) && typeof x[0] === "string" && typeof x[1] === "string").slice(-80);
    return list.map((x, i) => {
      const entry = [x[0], x[1]];
      const sources = Array.isArray(x[2]) ? x[2].filter(s => typeof s === "string") : null;
      const cards = i >= list.length - CARD_KEEP ? cleanCards(x[3]) : [];
      if (sources || cards.length) entry.push(sources || []);
      if (cards.length) entry.push(cards);
      return entry;
    });
  }
  function cleanDone(d) {
    const out = {};
    if (isObject(d)) for (const [k, v] of Object.entries(d)) if (v === true && TICK_IDS.includes(k)) out[k] = true;
    return out;
  }

  // Accepts a stored case from any version of the adviser room. Never throws.
  function migrateCase(stored) {
    const c = blankCase();
    if (!isObject(stored)) return c;
    if (stored.version === 2) {
      for (const k of CASE_FIELDS) if (typeof stored[k] === typeof c[k]) c[k] = stored[k];
      if (Array.isArray(stored.needs)) c.needs = stored.needs.filter(k => Object.hasOwn(R.CATALOGUE, k));
      for (const k of Object.keys(ENUMS)) if (!ENUMS[k].includes(c[k])) c[k] = "";
      c.history = cleanHistory(stored.history);
      c.done = cleanDone(stored.done);
      return c;
    }
    if (!Array.isArray(stored.history)) return c;
    // Version 1 (first adviser room): free-text work note, fixed Maria case.
    c.history = cleanHistory(stored.history);
    c.workNote = str(stored.work);
    const trip = Number(stored.trip);
    if (Number.isInteger(trip) && trip >= 1 && trip <= 999) c.trip = trip;
    if (PRIORITIES.includes(stored.priority)) c.priority = stored.priority;
    c.draft = str(stored.draft, DRAFT_LIMIT);
    c.activities = str(stored.activities);
    c.existing = str(stored.existing);
    return c;
  }

  const validDate = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v;
  function profileOf(c) { return {policy: c.policy, work: c.work, level: c.level, home: c.home}; }

  // ---- Dates, open items and ticks ----
  function today() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  const daysBetween = (from, to) => Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000);
  // Every id a tick can have: documents of any route plus the actions.
  const ACTIONS = {applied: "Apply to SVA Zurich for the exemption", insured: "Take out Swiss health insurance", enquiry: "Send your enquiry"};
  const TICK_IDS = [...new Set([R.POLICY.ehic, R.POLICY.priv, R.POLICY.none].flatMap(policy => R.packDocs({policy, work: "No Swiss employment"})))].concat(Object.keys(ACTIONS));
  const FACT_LABELS = {name: "Tell Mila your name", policy: "Your current health insurance", work: "Any paid work in Switzerland", level: "Your programme",
    home: "Your canton of residence", arrival: "Your arrival date", departure: "Your departure date"};
  function tickables(c) {
    const route = R.healthRoute(profileOf(c));
    const list = [];
    if (route.id === "ehic" || route.id === "private") {
      for (const doc of R.packDocs(profileOf(c))) list.push({id: doc, label: doc, kind: "doc"});
      list.push({id: "applied", label: ACTIONS.applied, kind: "action"});
    }
    if (route.id === "swiss" || route.id === "none") list.push({id: "insured", label: ACTIONS.insured, kind: "action"});
    if (c.draft) list.push({id: "enquiry", label: ACTIONS.enquiry, kind: "action"});
    return list;
  }
  function gaps(c) {
    if (!c.trip) return [];
    const text = R.tripCheck(c.trip, c.arrival || undefined, c.departure || undefined).text;
    const [limit, period] = text.split(" Your stay");
    const out = [];
    if (c.trip > R.SAMPLE_POLICY.limitDays) out.push({id: "gap:trip-limit", label: limit, kind: "gap"});
    if (period && c.arrival && c.departure) out.push({id: "gap:policy-period", label: "Your stay" + period, kind: "gap"});
    return out;
  }
  function openItems(c, day) {
    const done = c.done || {};
    const route = R.healthRoute(profileOf(c));
    const out = {today: day, route: route.id};
    if (c.arrival && route.id !== "unsure") {
      out.deadline = R.exemptionDeadline(c.arrival);
      out.daysLeft = daysBetween(day, out.deadline);
    }
    const facts = Object.keys(FACT_LABELS).filter(k => !c[k]).map(k => ({id: "fact:" + k, label: FACT_LABELS[k], kind: "fact", tickable: false, done: false}));
    const ticks = tickables(c).map(t => ({...t, tickable: true, done: done[t.id] === true}));
    out.items = [...facts, ...ticks.filter(t => !t.done), ...gaps(c).map(g => ({...g, tickable: false, done: false})), ...ticks.filter(t => t.done)];
    return out;
  }
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const longDate = iso => { const [y, m, d] = iso.split("-").map(Number); return d + " " + MONTHS[m - 1] + " " + y; };
  // A returning student gets one welcome-back, not one per reload.
  function needsWelcomeBack(c) {
    const h = Array.isArray(c.history) ? c.history : [];
    const last = h.at(-1);
    return h.some(e => e[0] !== "Adviser") && !(Array.isArray(last?.[3]) && last[3].some(k => k.welcome));
  }
  function welcomeBack(c, day) {
    const o = openItems(c, day);
    const open = o.items.filter(i => !i.done);
    let text = "Welcome back" + (c.name ? ", " + c.name : "") + ".";
    if (!open.length) text += " Everything on your list is done.";
    else {
      text += " Still open: " + open[0].label.replace(/\.$/, "") + ".";
      if (o.deadline && open.some(i => i.tickable)) {
        const d = o.daysLeft;
        text += d >= 0 ? " Your deadline to prove health cover is " + longDate(o.deadline) + ", " + (d === 0 ? "today" : d + (d === 1 ? " day" : " days") + " from today") + "."
          : " Your deadline to prove health cover was " + longDate(o.deadline) + ", " + -d + (d === -1 ? " day" : " days") + " ago. Act now.";
      }
    }
    return {text, card: {tool: "open_items", output: o, source: R.SOURCES.health, welcome: true}};
  }
  // Adviser case -> planner fields (one way, on the student's request). null when there is nothing to hand over.
  function toPlannerState(c) {
    if (!c || !(c.name || c.policy || c.work || c.arrival)) return null;
    const done = c.done || {};
    const docs = {};
    for (const k of Object.keys(done)) if (done[k] === true && !Object.hasOwn(ACTIONS, k)) docs[k] = true;
    return {profile: {first: c.name, policy: c.policy, work: c.work, level: c.level, home: c.home},
      arrival: c.arrival, departure: c.departure, needs: [...c.needs], priority: PRIORITY_KEYS[c.priority] || "",
      tripDays: c.trip || 0, docs, exemption: done.applied ? "pending" : "prepare"};
  }
  function routeStatus(c) {
    const route = R.healthRoute(profileOf(c));
    if (route.id === "ehic") return tickables(c).filter(t => t.id !== "enquiry").every(t => (c.done || {})[t.id]) ? {label: "Ready", level: "green"} : {label: "Check", level: "amber"};
    if (route.id === "private") return {label: "Check", level: "amber"};
    if (route.id === "swiss" || route.id === "none") return {label: "Stop", level: "red"};
    return {label: "Info", level: "grey"};
  }
  function keyFacts(c) {
    const out = {};
    for (const k of ["name", "policy", "work", "level", "home", "arrival", "departure", "trip", "needs", "priority"])
      if (Array.isArray(c[k]) ? c[k].length : c[k]) out[k] = c[k];
    return out;
  }
  function stillToAsk(c) {
    return ["name", "policy", "work", "level", "home", "arrival", "departure"].filter(k => !c[k]);
  }

  // Returns [newValue] or {error}
  function validate(field, value, c) {
    if (!CASE_FIELDS.includes(field)) return {error: "Unknown field. Use one of: " + CASE_FIELDS.join(", ")};
    if (Object.hasOwn(ENUMS, field)) {
      if (value === "" || ENUMS[field].includes(value)) return [value];
      return {error: field + " must be one of: " + ENUMS[field].map(v => JSON.stringify(v)).join(", ")};
    }
    if (field === "arrival" || field === "departure") {
      if (value === "") return [value];
      if (!validDate(value)) return {error: field + " must be a date in the form YYYY-MM-DD"};
      const arrival = field === "arrival" ? value : c.arrival, departure = field === "departure" ? value : c.departure;
      if (arrival && departure && departure <= arrival) return {error: "departure must be after arrival (" + arrival + ")"};
      return [value];
    }
    if (field === "trip") {
      const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
      if (!Number.isInteger(n) || n < 1 || n > 999) return {error: "trip must be a whole number of days from 1 to 999"};
      return [n];
    }
    if (field === "needs") {
      const list = Array.isArray(value) ? value : typeof value === "string" ? value.split(",").map(s => s.trim()).filter(Boolean) : null;
      if (!list) return {error: "needs must be a comma-separated list of: " + Object.keys(R.CATALOGUE).join(", ")};
      const bad = list.filter(k => !Object.hasOwn(R.CATALOGUE, k));
      if (bad.length) return {error: "Unknown cover " + bad.join(", ") + ". needs must be one of: " + Object.keys(R.CATALOGUE).join(", ")};
      return [[...new Set(list)]];
    }
    if (typeof value !== "string") return {error: field + " must be text"};
    if (field === "name") return [value.trim().slice(0, 80)];
    return [value.slice(0, field === "draft" ? DRAFT_LIMIT : TEXT_LIMIT)];
  }

  function priorityKey(p) {
    if (Object.hasOwn(PRIORITY_KEYS, p)) return PRIORITY_KEYS[p];
    return ["price", "deductible", "contact"].includes(p) ? p : "";
  }
  function buildDraft(c, question) {
    const who = c.name || "an incoming exchange student";
    const facts = [
      c.policy && "Current health insurance: " + c.policy + ".",
      (c.work || c.workNote) && "Paid work: " + [c.work, c.workNote].filter(Boolean).join(" (") + (c.work && c.workNote ? ")" : "") + ".",
      c.level && "Programme: " + c.level + ".",
      c.home && "Canton of residence: " + c.home + ".",
      c.arrival && "Stay: " + c.arrival + (c.departure ? " to " + c.departure : "") + ".",
    ].filter(Boolean);
    return ("Hello,\n\nI am " + who + " in Switzerland. " + facts.join(" ") + "\n\nMy question: " + question.trim() +
      "\n\nCould you tell me which documents you need from me and by when?\n\nKind regards,\n" + (c.name || "")).trim().slice(0, DRAFT_LIMIT);
  }

  const TOOLS = [
    {name: "update_case", description: "Record one fact the student has confirmed. Enum fields must use the exact listed values. Dates are YYYY-MM-DD. trip is the longest leisure trip in whole days. needs is a comma-separated list of Health, Liability, Household, Travel. workNote is free text about jobs (where, when). draft is an editable enquiry text.",
      parameters: {type: "object", properties: {
        field: {type: "string", enum: CASE_FIELDS},
        value: {type: "string", description: "policy: " + R.FIELDS.policy.join(" | ") + ". work: " + R.FIELDS.work.join(" | ") + " (any paid work physically done in Switzerland, incl. internships and part-time jobs, counts as Working in Switzerland). level: " + R.FIELDS.level.join(" | ") + ". home: " + R.FIELDS.home.join(" | ") + ". priority: " + PRIORITIES.join(" | ") + "."},
      }, required: ["field", "value"], additionalProperties: false}},
    {name: "health_route", description: "Which Swiss health-insurance route applies to the recorded case (Swiss insurance, EHIC exemption, private policy, none), with required documents and the exemption deadline. Call it before saying anything about the health-insurance obligation or exemptions.",
      parameters: {type: "object", properties: {}, additionalProperties: false}},
    {name: "cover_check", description: "Readiness check of the student's existing cover for an exemption application.",
      parameters: {type: "object", properties: {
        travelOnly: {type: "boolean", description: "The student's only cover is a travel insurance policy"},
        standard: {type: "string", enum: ["unknown", "ok", "gaps"], description: "Whether a private policy matches Swiss basic insurance"},
      }, additionalProperties: false}},
    {name: "life_event", description: "What changes if the student's situation changes. Does not change the case: confirm with the student, then record the change with update_case.",
      parameters: {type: "object", properties: {id: {type: "string", enum: Object.keys(R.LIFE_EVENTS), description: Object.entries(R.LIFE_EVENTS).map(([k, e]) => k + " = " + e.title).join("; ")}}, required: ["id"], additionalProperties: false}},
    {name: "trip_check", description: "Check a leisure trip length against the student's fictional sample travel policy.",
      parameters: {type: "object", properties: {days: {type: "integer", minimum: 1, maximum: 999}}, required: ["days"], additionalProperties: false}},
    {name: "compare_offers", description: "Rank the fictional StudentCover plans for the case's needs (default Liability) and stay. Needs arrival and departure in the case.",
      parameters: {type: "object", properties: {priority: {type: "string", enum: PRIORITIES}}, additionalProperties: false}},
    {name: "simulate_costs", description: "What the student would pay themselves under Swiss basic insurance for one treatment case, per franchise level.",
      parameters: {type: "object", properties: {
        cost: {type: "number", minimum: 0, description: "Treatment cost in CHF"},
        days: {type: "integer", minimum: 0, description: "Hospital days"},
        under25: {type: "boolean"},
      }, required: ["cost", "days", "under25"], additionalProperties: false}},
    {name: "exemption_pack", description: "Documents to prepare, deadline and where to apply for the health-insurance exemption.",
      parameters: {type: "object", properties: {}, additionalProperties: false}},
    {name: "open_items", description: "What is still open for the student, most urgent first: missing facts, documents and actions they have not ticked off, gaps, and the deadline to prove health cover with the days left from today. Call it at the start of a returning conversation.",
      parameters: {type: "object", properties: {}, additionalProperties: false}},
    {name: "mark_done", description: "Tick an open item off (or untick it) after the student confirmed it, e.g. a document is ready or they applied to SVA Zurich. item must be the id of a tickable item from open_items.",
      parameters: {type: "object", properties: {item: {type: "string"}, done: {type: "boolean"}}, required: ["item", "done"], additionalProperties: false}},
    {name: "draft_enquiry", description: "Write an editable enquiry for the student from the recorded case and their question. It is shown on the shared screen; the student reviews and sends it themselves.",
      parameters: {type: "object", properties: {question: {type: "string", maxLength: 600}}, required: ["question"], additionalProperties: false}},
  ];

  const handlers = {
    update_case(args, c) {
      const {field, value} = args;
      const v = validate(field, value, c);
      if (!Array.isArray(v)) return {output: v};
      const before = c[field];
      c[field] = v[0];
      if ((field === "work" || field === "policy") && before !== v[0]) c.draft = "";
      return {output: {ok: true, case: keyFacts(c), stillToAsk: stillToAsk(c)}, update: {field, value}};
    },
    health_route(args, c) {
      const r = R.healthRoute(profileOf(c));
      const out = {id: r.id, title: r.title, body: r.body, docs: r.docs};
      if (r.alt) out.alt = r.alt;
      if (c.arrival && ["ehic", "private", "none"].includes(r.id)) out.deadline = R.exemptionDeadline(c.arrival);
      const missing = stillToAsk(c).filter(k => ["policy", "work", "level", "arrival"].includes(k));
      if (missing.length) out.stillToAsk = missing;
      return {output: out, source: R.SOURCES.health};
    },
    cover_check(args, c) {
      if (args.standard !== undefined && !["unknown", "ok", "gaps"].includes(args.standard)) return {output: {error: "standard must be one of: unknown, ok, gaps"}};
      return {output: R.coverCheck(profileOf(c), {travelOnly: args.travelOnly === true, standard: args.standard || "unknown", docs: {}}), source: R.SOURCES.health};
    },
    life_event(args, c) {
      const e = R.LIFE_EVENTS[args.id];
      if (!e) return {output: {error: "id must be one of: " + Object.keys(R.LIFE_EVENTS).join(", ")}};
      const after = {...profileOf(c), ...({job: {work: "Working in Switzerland"}, phd: {level: "PhD"}, canton: {home: "Another canton"}}[args.id] || {})};
      const r = R.healthRoute(after);
      return {output: {title: e.title, text: e.text, newRoute: {id: r.id, title: r.title, docs: r.docs}}, source: R.SOURCES.health};
    },
    trip_check(args, c) {
      const days = Number(args.days);
      if (!Number.isInteger(days) || days < 1 || days > 999) return {output: {error: "days must be a whole number from 1 to 999"}};
      return {output: R.tripCheck(days, c.arrival || undefined, c.departure || undefined), source: R.SOURCES.travel};
    },
    compare_offers(args, c) {
      if (!c.arrival || !c.departure) return {output: {error: "arrival and departure needed"}};
      const priority = priorityKey(args.priority) || priorityKey(c.priority) || "price";
      const needs = c.needs.length ? c.needs : ["Liability"];
      const p = R.comparePlans({needs, priority, arrival: c.arrival, departure: c.departure});
      return {output: {needs, priority, months: p.months, best: R.PLANS[p.best].name, reason: p.reason,
        offers: p.ranked.slice(0, 3).map(o => ({name: o.name, monthly: o.monthly, stay: o.stay, deductible: o.deductible, insurers: o.providers.length})),
        note: "Fictional sample premiums in CHF. Stay totals include one CHF 5 service fee per semester. Deductible is per optional-cover claim."}, source: R.SOURCES.plans};
    },
    simulate_costs(args) {
      const cost = Number(args.cost), days = Number(args.days ?? 0);
      if (!Number.isFinite(cost) || cost < 0 || cost > 1e6) return {output: {error: "cost must be a number of CHF from 0 to 1000000"}};
      if (!Number.isInteger(days) || days < 0 || days > 365) return {output: {error: "days must be a whole number from 0 to 365"}};
      return {output: {...R.simulateCosts({cost, days, under25: args.under25 === true}), note: "After the franchise you pay 10% up to CHF 700 per year, plus CHF 15 per hospital day (not under 25). Dental treatment is not covered."}, source: R.SOURCES.costs};
    },
    exemption_pack(args, c, env) {
      const r = R.healthRoute(profileOf(c));
      const out = {route: r.id, docs: R.packDocs(profileOf(c)), where: "SVA Zurich online application (canton of Zurich)"};
      if (c.arrival) { out.deadline = R.exemptionDeadline(c.arrival); out.daysLeft = daysBetween(env.today, out.deadline); }
      if (r.id === "swiss") out.note = "No exemption while working in Switzerland. Plan Swiss health insurance.";
      if (r.id === "unsure") out.note = "Find out the type of current cover first.";
      if (c.home === "Another canton") out.where = "The cantonal authority of the canton where you live";
      return {output: out, source: R.SOURCES.health};
    },
    open_items(args, c, env) {
      return {output: openItems(c, env.today), source: R.SOURCES.health};
    },
    mark_done(args, c, env) {
      if (typeof args.done !== "boolean") return {output: {error: "done must be true or false"}};
      const allowed = openItems(c, env.today).items.filter(i => i.tickable).map(i => i.id);
      if (!allowed.includes(args.item)) return {output: {error: "item must be one of: " + allowed.map(i => JSON.stringify(i)).join(", ")}};
      c.done = {...(c.done || {})};
      if (args.done) c.done[args.item] = true; else delete c.done[args.item];
      return {output: {ok: true, item: args.item, done: args.done}, update: {field: "done", value: {item: args.item, done: args.done}}};
    },
    draft_enquiry(args, c) {
      if (typeof args.question !== "string" || !args.question.trim()) return {output: {error: "question must be text"}};
      c.draft = buildDraft(c, args.question.slice(0, TEXT_LIMIT));
      return {output: {draft: c.draft}, update: {field: "draft", value: c.draft}};
    },
  };

  function runTool(name, args, caseData, env) {
    const context = {today: env && validDate(env.today) ? env.today : today()};
    const original = caseData && typeof caseData === "object" ? caseData : blankCase();
    try {
      if (!Object.hasOwn(handlers, name)) return {output: {error: "Unknown tool " + String(name).slice(0, 40)}, case: original};
      const working = clone(original);
      const result = handlers[name](isObject(args) ? args : {}, working, context);
      if (result.output.error) return {output: result.output, case: original};
      return {...result, case: working};
    } catch (err) {
      return {output: {error: "Tool failed: " + String(err && err.message).slice(0, 200)}, case: original};
    }
  }

  return {PRIORITIES, CASE_FIELDS, CARD_TOOLS, TOOLS, blankCase, migrateCase, runTool, keyFacts, today, openItems, routeStatus, needsWelcomeBack, welcomeBack, toPlannerState};
});
