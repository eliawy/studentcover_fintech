// Nicolas Engel's case: conversation, plan, application, letters and adviser answers.
window.SCStory = (() => {
  const facts = [
    { key: "home", label: "Main home", icon: "home" },
    { key: "stay", label: "Stay in Zurich", icon: "calendar" },
    { key: "cover", label: "Health insurance", icon: "shield" },
    { key: "work", label: "Paid work", icon: "briefcase" },
    { key: "permit", label: "Residence permit", icon: "doc" },
    { key: "housing", label: "Housing", icon: "key" },
    { key: "travel", label: "Trips planned", icon: "plane" },
    { key: "liability", label: "Liability cover", icon: "umbrella" }
  ];

  // live: Nicolas answers himself. The rest of a real consultation is completed from his profile.
  // flag "" removes an earlier flag; ack is spoken after the answer.
  // last: the live call ends after this answer. Mic off, no more voice; the rest comes from the profile.
  const turns = [
    { id: "q1", q: "Hi Nicolas, I’m your StudentCover adviser. Let’s get your insurance sorted for Zurich. Where is your main home, and how long are you staying?",
      a: "I’m from Freiburg. I’m at UZH until February.",
      set: { home: "Germany (Freiburg)", stay: "UZH exchange · until Feb 2027" }, flag: { stay: "Arrival to confirm" }, live: true },
    { id: "q2", q: "Thanks. How are you insured at home?",
      a: "Through my parents, I think.",
      set: { cover: "Through his parents · type unclear" }, flag: { cover: "To check" }, live: true },
    { id: "q2b", q: "That matters a lot here. Is it statutory, like TK or AOK, or private? It says on your insurance card.",
      a: "TK. I have the card here.",
      set: { cover: "Techniker Krankenkasse · statutory · family insured · EHIC" }, flag: { cover: "" }, live: true },
    { id: "q3", q: "Good, then you can most likely keep it. Will you do any paid work here, even a small student job?",
      a: "Maybe a student assistant job later.",
      set: { work: "None at the moment · possible student job later" }, flag: { work: "Reminder set" }, live: true,
      ack: { id: "q3ack", text: "Good to know. Tell me before you start, because a paid job here can mean you need Swiss insurance instead." } },
    { id: "q4", q: "When exactly did you arrive in Zurich?",
      a: "On the 14th of September.",
      set: { stay: "UZH exchange · 14 Sep 2026 to 13 Feb 2027" }, flag: { stay: "" }, last: true },
    { id: "q5", q: "Have you received your residence permit yet?",
      a: "Not yet, my appointment is next week.",
      set: { permit: "L permit · applied, not issued yet" }, flag: { permit: "Follow up" } },
    { id: "q6", q: "Where will you live in Zurich?",
      a: "In a shared flat in Oerlikon with two flatmates.",
      set: { housing: "Shared flat · Oerlikon · 2 flatmates" } },
    { id: "q7", q: "Any trips planned during the semester?",
      a: "A ski weekend in Laax in January.",
      set: { travel: "Ski weekend · Laax · January" } },
    { id: "q8", q: "Last one: do you have liability insurance?",
      a: "Through my parents’ policy in Germany.",
      set: { liability: "Parents’ family policy · Germany" }, flag: { liability: "Check needed" } }
  ];

  const summary = "Here’s what that means for you. I’ve prepared your exemption application for SVA Zürich, due by 14 December. Your parents’ liability policy may not cover damage to a rented flat in Switzerland. Your EHIC covers treatment on the ski weekend, but only part of a mountain rescue, so I’ve flagged that. And if you take a paid job, tell me before it starts, because the rules change.";

  const plan = [
    { id: "sva", tone: "main", icon: "shield", kicker: "Health insurance · required", title: "Exemption application for SVA Zürich",
      body: "Apply to keep your German TK cover. Your answers for SVA\u2019s online form are prepared from this conversation. You check them and submit the form yourself.", status: "Ready to check", due: "Due 14 Dec 2026", cta: "Prepare SVA form" },
    { id: "liability", tone: "", icon: "umbrella", kicker: "Liability and household", title: "Cover for your shared flat",
      body: "Your parents’ policy may not cover damage to a rented flat in Switzerland. Four partner insurers, compared for your flat.", status: "4 offers", cta: "Compare offers" },
    { id: "travel", tone: "warn", icon: "plane", kicker: "Travel · Laax ski weekend", title: "Mountain rescue is only partly covered",
      body: "Your EHIC covers treatment like Swiss basic insurance, but only part of rescue and transport costs. A rescue membership costs about CHF 40 a year.", status: "Check" },
    { id: "deadline", tone: "", icon: "calendar", kicker: "Deadline", title: "14 December 2026",
      body: "Three months after you moved to Zurich. StudentCover reminds you two weeks before.", status: "Tracked", cta: "Add to calendar" },
    { id: "job", tone: "soft", icon: "briefcase", kicker: "If you take a student job", title: "We check again before it starts",
      body: "Paid work in Switzerland can change which health insurance you need. Tell your adviser as soon as you know.", status: "Reminder on" }
  ];

  const form = [
    { title: "Applicant", rows: [["Name", "Nicolas Engel"], ["Date of birth", "12 Mar 2003"], ["Nationality", "Germany"], ["Address in Zurich", "Schaffhauserstrasse 120, 8057 Zürich"], ["Main home", "Lindenstraße 12, 79098 Freiburg, Germany"]] },
    { title: "Stay in Switzerland", rows: [["Reason", "Exchange semester, University of Zurich"], ["Arrival", "14 Sep 2026"], ["End of stay", "13 Feb 2027"]] },
    { title: "Health insurance", rows: [["Insurer", "Techniker Krankenkasse (TK), Germany"], ["Type", "Statutory, European Health Insurance Card"], ["EHIC valid until", "31 Dec 2029"]] },
    { title: "Employment", rows: [["Paid work in Switzerland", "None"]] },
    { title: "Request", rows: [["Route", "Exemption for students insured in an EU state (EHIC)"], ["From", "14 Sep 2026"]] }
  ];

  const docs = {
    ehic: { name: "EHIC_TK_front_back.pdf", label: "EHIC, front and back", meta: "Added 21 Sep · 2 pages", have: true, mb: 0.8 },
    enrol: { name: "UZH_Enrolment_Confirmation_HS26.pdf", label: "Enrolment confirmation", meta: "Issued by UZH · 1 page", have: false, mb: 0.3 },
    contract: { name: "Employment_contract_UZH_assistant.pdf", label: "Employment contract", meta: "UZH · student assistant", have: false }
  };

  // SVA Zürich's official online form (eAdminPortal), walked through on 7 Dec 2026 with fictional data and not submitted.
  // It has five steps, cannot be saved partway and ends with a captcha, so the student fills it in and submits it in one go.
  // Rows: [field, what to enter, source] where source is "call", "profile" or "you" (only the student can do it).
  const sva = {
    url: "https://www.eadminportal.ch/svazh/ekvg/ekvg/form/#/wizard",
    limitMb: 20,
    steps: [
      { n: 1, title: "Notes and declarations", rows: [["Declarations", "You confirm them before sending", "you"]] },
      { n: 2, title: "Applicant", rows: [
        ["Title", "Herr", "profile"], ["First name", "Nicolas", "profile"], ["Surname", "Engel", "profile"],
        ["Date of birth", "12.03.2003", "profile"], ["Civil status", "ledig (single)", "profile"], ["Nationality", "Deutschland", "profile"],
        ["Residence permit", "L (applied, not issued yet)", "call"], ["Email", "nicolas.engel@example.org", "profile"],
        ["Swiss address", "Schaffhauserstrasse 120, 8057 Zürich, Schweiz", "call"], ["Children", "No", "profile"],
        ["Employment", "Not employed", "call"],
        ["Health insurance", "Techniker Krankenkasse (TK), statutory insurance abroad; tick \u201cco-insured via family\u201d", "call"]] },
      { n: 3, title: "Details", rows: [
        ["Education", "In Switzerland", "call"], ["Leave Switzerland afterwards?", "Yes", "call"],
        ["Home-country address", "Lindenstraße 12, 79098 Freiburg, Deutschland", "call"], ["Type of education", "Student", "call"],
        ["Reason for stay", "Resident in Switzerland, not employed", "call"], ["Benefits received", "None", "profile"]] },
      { n: 4, title: "Attachments", uploads: [
        { doc: "ehic", label: "Insurance proof: EHIC, front and back", required: true },
        { doc: "enrol", label: "Swiss education proof: enrolment confirmation", required: true },
        { doc: "permit", label: "Residence permit, front and back", required: false, note: "Not issued yet. SVA asks for it only if available." }] }
    ]
  };

  // SVA Zürich accepts applications only through its own online form (walked through on 7 Dec 2026, see sva.url):
  // StudentCover prepares the answers and the student submits. Shown before SVA's form is opened.
  const svaShare = {
    sent: ["Your answers on this page", "EHIC, front and back", "Enrolment confirmation from UZH"],
    kept: ["Your flat and flatmates", "Your trips and travel cover", "Your liability insurance", "Offers you compare"]
  };

  // Liability and household for the shared flat, sent through a simulated partner channel (the registered-
  // intermediary route that comparison services use). Insurers are invented. Premiums are placeholders in the range of
  // published Swiss offers (liability alone from about CHF 100 a year); Kestrel matches the CHF 150 a year in the thesis model (§4.3).
  // Order: offers that cover what Nicolas needs first, then by price. Commission does not change the order.
  const liability = {
    needs: ["Shared flat · Oerlikon", "2 flatmates", "Tenant damage covered", "Household contents CHF 10,000"],
    offers: [
      { id: "kestrel", insurer: "Kestrel Insurance", short: "KI", product: "Student Flat", monthly: 12.50, fits: true, tag: "Cheapest that fits",
        cover: [["Personal liability CHF 5 m", true], ["Tenant damage", true], ["Household contents CHF 10,000", true], ["Deductible CHF 500", null]] },
      { id: "lumen", insurer: "Lumen Direkt", short: "LD", product: "Young Living", monthly: 13.90, fits: true, tag: "Lowest deductible",
        cover: [["Personal liability CHF 5 m", true], ["Tenant damage", true], ["Household contents CHF 10,000", true], ["Deductible CHF 200", null]] },
      { id: "ufera", insurer: "Ufera", short: "UF", product: "Campus Plus", monthly: 16.80, fits: true, tag: "",
        cover: [["Personal liability CHF 10 m", true], ["Tenant damage", true], ["Household contents CHF 10,000", true], ["Bicycle theft included", true]] },
      { id: "nordhang", insurer: "Nordhang", short: "NH", product: "Basic", monthly: 6.90, fits: false, tag: "Doesn’t cover tenant damage",
        cover: [["Household contents CHF 10,000", true], ["Personal liability", false], ["Tenant damage", false], ["Deductible CHF 200", null]] }
    ],
    sent: [["Name", "Nicolas Engel"], ["Date of birth", "12 Mar 2003"], ["Address", "Schaffhauserstrasse 120, 8057 Zürich"], ["Email", "nicolas.engel@example.org"], ["Living situation", "Shared flat, 2 flatmates"], ["Household contents", "CHF 10,000"], ["Start date", "1 Oct 2026"]],
    kept: ["Health insurance and EHIC", "Residence permit", "Paid work", "Trips", "Your documents"]
  };

  const receipt = {
    from: "SVA Zürich", subject: "Eingangsbestätigung · KVG-2026-48213",
    de: ["Sehr geehrter Herr Engel", "Wir bestätigen den Eingang Ihres Gesuchs um Befreiung von der Krankenversicherungspflicht vom 28. September 2026.", "Ihr Gesuch wird unter der Referenz KVG-2026-48213 bearbeitet. Bitte halten Sie diese Referenz bei Rückfragen bereit.", "Freundliche Grüsse", "SVA Zürich · Krankenversicherungspflicht"],
    en: ["SVA has received your application.", "Your reference is KVG-2026-48213.", "Nothing for you to do. Your German insurance covers you while SVA reviews."]
  };
  const decision = {
    from: "SVA Zürich", subject: "Verfügung · Befreiung von der Versicherungspflicht",
    de: ["Sehr geehrter Herr Engel", "Gestützt auf Ihr Gesuch vom 28. September 2026 befreien wir Sie für die Dauer Ihres Studienaufenthalts von der Krankenversicherungspflicht in der Schweiz.", "Die Befreiung gilt vom 14. September 2026 bis zum 13. Februar 2027.", "Sie gilt nur, solange Sie in Deutschland versichert sind und in der Schweiz keine Erwerbstätigkeit ausüben. Änderungen sind uns umgehend zu melden.", "Freundliche Grüsse", "SVA Zürich · Krankenversicherungspflicht"],
    en: ["Approved: you don’t need Swiss health insurance.", "Valid from 14 Sep 2026 to 13 Feb 2027, the end of your exchange.", "It only holds while you stay insured in Germany and don’t work in Switzerland.", "If that changes, you must tell SVA straight away. StudentCover will help you do it."]
  };

  return { facts, turns, summary, plan, form, sva, svaShare, liability, docs, receipt, decision };
})();
