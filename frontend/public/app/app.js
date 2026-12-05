function studentCover() {
  const app = document.querySelector("#app"), intake=window.StudentCoverIntake, glyph=window.StudentCoverIcons.mark;
  const steps = [
    "Arrival profile",
    "Coverage comparison",
    "Review request",
    "Insurance dashboard",
  ];
  const sva =
    "https://svazurich.ch/unsere-produkte/weitere-produkte/krankenversicherung--kvg-/compulsory-health-insurance/krankenversicherungspflicht-wer-hat-anspruch.html";
  const fields = {
    school: ["ETH Zurich", "University of Zurich"],
    level: ["Master", "Bachelor", "Exchange", "PhD"],
    home: ["Zurich", "Another canton"],
    policy: ["EU/EFTA/UK state insurance (EHIC or GHIC)", "Private insurance from an EU or non-EU country", "No current cover", "Unsure"],
    work: intake.work,
  };
  const labels = {
    school: "University",
    level: "Programme",
    home: "Canton of residence",
    policy: "Current health insurance",
    work: "Paid work during your stay (including internships)",
  };
  const catalogue = {
    Health: [
      60,
      64,
      "Campus Health Insurance",
      "Health benefits subject to official terms",
    ],
    Liability: [8, 6, "Lake Mutual Insurance", "Damage to third-party property"],
    Household: [7, 5, "Lake Mutual Insurance", "Personal belongings at home"],
    Travel: [6, 4, "Transit Travel Insurance", "Trip interruption"],
  };
  const origin = new URLSearchParams(location.search).get("from");
  const campus = origin === "eth" ? "ETH Zurich" : origin === "uzh" ? "University of Zurich" : "";
  document.body.dataset.theme = origin === "uzh" ? "uzh" : "";
  document.querySelector("#affil").textContent = origin === "uzh" ? "Independent service. Not affiliated with the University of Zurich." : "";
  const toolsDefault = () => ({open:{}, letter:"", letterRun:false, travelOnly:false, standard:"unknown", docs:{}, event:"", scenario:"leg", cost:6000, days:3, under25:true});
  const fresh = () => ({
    step: -1, showIntake:false, importMessage:"",
    example: false,
    tripDays: 7,
    roomDecision: "compare",
    campus,
    profile: {},
    arrival: "",
    needs: ["Liability", "Travel"],
    route: "",
    imported: false,
    replies: {},
    months: 6,
    departure: "",
    customDeparture: false,
    budget: "",
    sampleFound: false,
    evidenceConfirmed: false,
    exemption: "prepare",
    requests: [],
    activeRequest: -1,
    supplement: false,
    priority: "price",
    excluded: [],
    tools: toolsDefault(),
    wallet: null,
    share: {recipient:"sva", optional:{}, result:null, tamper:null, token:""},
  });
  let state = fresh(), resumeStep = -1, resumeRoom = "", adviserOpened = false, generation = 0;
  history.replaceState({studentCoverStep:-1, studentCoverGeneration:generation}, "");
  function openHealthRequest() {
    const detail=window.StudentCoverPacket.fromPlanner(state.profile);
    window.dispatchEvent(new CustomEvent("planner-request", {detail}));
  }
  window.addEventListener("planner-room-open", event => {
    if (event.detail === "adviser") adviserOpened = true;
    if (state.step === -1) resumeRoom = event.detail;
  });
  window.addEventListener("adviser-import", ({detail})=>{
    if(state.example)return;
    const result=intake.merge(state.profile,detail);
    state.profile=result.profile;
    const choices={"Lowest price":"price","Lower deductible":"deductible"};
    if(Object.hasOwn(choices,detail.priority))state.priority=choices[detail.priority];
    state.importMessage=result.count ? "Adviser notes added to blank fields. Review them before continuing." : "No blank fields updated. Your form answers were kept.";
    state.showIntake=true;go(0);
  });
  let photoUrl = "";
  let pdfName = "";
  let photoVersion = 0;
  function clearPhoto() {
    photoVersion++;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = "";
    pdfName = "";
    state.sampleFound = false;
    state.evidenceConfirmed = false;
  }
  const sampleStart = "2028-08-01";
  const sampleEnd = "2029-07-31";
  function evidenceReview() {
    return `<section class="evidence"><h3>Policy review assistant</h3><p>Matched to the classroom sample. Check the facts against page 1 before using them.</p>
      <dl class="record"><div><dt>Policy period</dt><dd>1 August 2028 to 31 July 2029</dd></div>
      <div><dt>Territory and duration</dt><dd>“Leisure trips within Europe, including Switzerland, up to 30 days per trip.”</dd></div>
      <div><dt>Insured event</dt><dd>Trip interruption due to illness or injury on a covered leisure trip.</dd></div>
      <div><dt>Benefit limit</dt><dd>CHF 2,000 per trip for eligible unused prepaid costs.</dd></div>
      <div><dt>Exclusions</dt><dd>“Relocation costs, household losses and routine medical treatment.”</dd></div></dl>
      <label><input type="checkbox" id="confirm-evidence" ${state.evidenceConfirmed?"checked":""}> I checked these facts against the sample policy.</label></section>`;
  }
  function addMonths(isoDate, months) {
    const [year,month,day] = isoDate.split("-").map(Number);
    const end = new Date(Date.UTC(year,month+months,0));
    end.setUTCDate(Math.min(day,end.getUTCDate()));
    return end.toISOString().slice(0,10);
  }
  function updateDeparture(form) {
    const {arrival, departure} = form.elements;
    state.arrival = arrival.value;
    if (!state.customDeparture) {
      departure.value = state.arrival ? addMonths(state.arrival,state.months) : "";
    }
    state.departure = departure.value;
    const invalidOrder = state.arrival && state.departure && departure.valueAsNumber <= arrival.valueAsNumber;
    departure.setCustomValidity(invalidOrder ? "Choose a departure date after your arrival." : "");
  }
  function billingMonths() {
    const [startYear,startMonth] = state.arrival.split("-").map(Number);
    const [endYear,endMonth] = state.departure.split("-").map(Number);
    const months = (endYear-startYear)*12 + endMonth-startMonth;
    return months + Number(state.departure > addMonths(state.arrival,months));
  }
  function formatDate(date) {
    return new Date(date+"T12:00:00").toLocaleDateString("en-GB",{dateStyle:"medium"});
  }
  function policyReview() {
    const preview = pdfName
      ? `<p><strong>${escapeText(pdfName)}</strong> · <a href="${photoUrl}" target="_blank" rel="noopener">Read uploaded PDF ↗</a></p>`
      : `<img class="policy-photo" src="${photoUrl}" alt="Your selected contract photo">`;
    return `<details class="card" ${photoUrl || state.sampleFound ? "open" : ""}><summary><strong>Review insurance you already have (optional)</strong></summary>
      <p>Add an existing health, travel, liability or household policy to review what it covers. Your health-insurance answer above guides the exemption checklist. The file stays in this browser.</p>
      <p><a href="Maria-Rossi-sample-travel-policy.pdf" download>Download Sample travel policy (PDF)</a></p>
      <label class="photo-picker">Choose a contract PDF or photo<input id="policy-photo" type="file" accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"></label>
      <button type="button" class="line" id="load-sample">Open sample in demo</button>
      <p id="photo-message" role="status"></p>
      ${state.sampleFound ? evidenceReview() : ""}
      ${photoUrl || state.sampleFound ? `${photoUrl ? preview : '<p><a href="Maria-Rossi-sample-travel-policy.pdf" target="_blank" rel="noopener">Read sample policy, page 1 ↗</a></p>'}<p>After reading the benefits and exclusions, choose any cover you want to leave out of new quotes.</p><label>Category<select id="existing-category"><option value="">Choose a category…</option>${state.needs.map(k=>`<option>${k}</option>`).join("")}</select></label><button type="button" id="exclude-cover" disabled>Remove from comparison</button><button type="button" class="line" id="close-photo">Remove file</button>` : ""}
      </details>`;
  }
  async function displayPhoto(file) {
    if (!file) return;
    const version = ++photoVersion;
    const message = document.querySelector("#photo-message");
    const pdf = file.type === "application/pdf" || (!file.type && /\.pdf$/i.test(file.name));
    if ((!pdf && !["image/jpeg","image/png","image/webp"].includes(file.type)) || file.size > 12 * 1024 * 1024) {
      message.textContent = "Choose a PDF, JPG, PNG or WebP file up to 12 MB.";
      return;
    }
    const url = URL.createObjectURL(pdf ? file.slice(0,file.size,"application/pdf") : file);
    try {
      let isSample = false;
      if (pdf) {
        if (!(await file.slice(0,5).text()).startsWith("%PDF-")) throw Error();
        if (file.size === 2201 && globalThis.crypto?.subtle) {
          const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
          const hash = Array.from(bytes, byte=>byte.toString(16).padStart(2,"0")).join("");
          isSample = hash === "4884dd57db833d34d024913453e78b9826d84a4cc87fbbd7a69fa98b83ca8ced";
        }
      } else {
        const image = new Image();
        image.src = url;
        await image.decode();
      }
      if (version !== photoVersion || state.step !== 0) { URL.revokeObjectURL(url); return; }
      clearPhoto();
      photoUrl = url;
      pdfName = pdf ? file.name : "";
      state.sampleFound = isSample;
      render();
    } catch {
      URL.revokeObjectURL(url);
      if (version === photoVersion) message.textContent = "This file could not be opened. Try another PDF or photo.";
    }
  }
  const plans = {
    Bundle: {name:"Campus Essentials", carrier:"Campus Mutual Insurance", deductible:200, limit:5000},
    Plus: {name:"Campus Plus", carrier:"Alpine Union Insurance", deductible:100, limit:10000},
    Separate: {name:"By coverage category", deductible:300, limit:4000}
  };
  function carrier(route, category) { return plans[route].carrier || catalogue[category][2]; }
  function premium(route, category) {
    if (route === "Plus") return catalogue[category][0] + 3;
    return catalogue[category][route === "Bundle" ? 0 : 1];
  }
  function providers(route) { return [...new Set(state.needs.map(k=>carrier(route,k)))]; }
  function total(route) { return state.needs.reduce((sum,k)=>sum+premium(route,k),0); }
  function escapeText(value) {
    return String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  }
  const identity = {first:"Given name", last:"Family name", email:"Contact email", birth:"Date of birth"};
  function enrolmentRecord() {
    return {first:"Maria",last:"Rossi",email:"maria.rossi@example.org",birth:"2004-05-16",school:state.campus,level:programmes[state.campus]};
  }
  function recordList(record) {
    return Object.entries(record).map(([k,v])=>`<div><dt>${identity[k] || labels[k] || (k==="departure"?"Departure date":"Arrival date")}</dt><dd>${escapeText(v)}</dd></div>`).join("");
  }
  function choices() {
    return `<div class="checks">${Object.keys(catalogue)
      .map(
        (k) =>
          `<label><input type="checkbox" data-need="${k}" ${state.needs.includes(k) ? "checked" : ""}> ${k}</label>`,
      )
      .join("")}</div>`;
  }
  const programmes = { "ETH Zurich": "Master", "University of Zurich": "Exchange" };
  function welcome() {
    return `<p class="context">${campus || "Zurich"} · Pre-arrival planning</p>
      <p class="sc-welcome-tag"><span aria-hidden="true">👋</span> Welcome to StudentCover</p><h1>Plan your insurance for Switzerland</h1>
      <p class="lead">Start with your stay and the insurance you already have. See what you still need to check before comparing cover.</p>
      <div class="home-resume-actions">
        ${resumeRoom ? '<button id="resume-workspace">Continue where you left off →</button>' : ""}
        ${resumeStep >= 0 ? '<button ' + (resumeRoom ? 'class="line" ' : '') + 'id="resume-planner">Resume ' + (state.example ? 'sample plan' : 'your plan') + ' →</button>' : '<button ' + (resumeRoom ? 'class="line" ' : '') + 'id="launch">Start your plan →</button>'}
        ${adviserOpened && resumeRoom !== "adviser" ? '<button class="line" id="resume-adviser">Resume adviser →</button>' : ""}
      </div>
      ${resumeStep < 0 ? '<details class="card example-start"><summary>Try a sample exchange case</summary><p>Explore a fictional six-month stay with an existing travel policy and a room in a shared flat.</p><button class="line" id="example">Open sample case →</button></details>' : '<p class="muted">Your plan stays in this browser tab. Restart demo clears it.</p>'}`;
  }
  function semesterEvidence() {
    return `<p class="context">Zurich exchange · Classroom case</p><h1>What follows you to Zurich?</h1>
      <form><div class="card"><h2>Your stay and your trips</h2><p>This sample student has Italian health cover, does not work in Switzerland and rents a room in a shared flat. A leisure trip is a separate journey during the semester.</p>
      <div class="grid"><label>Arrival<input required name="arrival" type="date" value="${state.arrival}"></label>
      <label>Departure<input required name="departure" type="date" value="${state.departure}"></label>
      <label>Longest planned leisure trip (days)<input required id="trip-days" type="number" min="1" step="1" value="${state.tripDays}"></label></div></div>
      <section class="card"><h2>Travel interruption · personal policy</h2><p>1 Aug 2028 – 31 Jul 2029. Eligible European leisure trips, including Switzerland, up to 30 days each. Illness or injury can trigger up to CHF 2,000 for unused prepaid costs. Relocation, household losses and routine treatment are excluded.</p>
      <a href="Maria-Rossi-sample-travel-policy.pdf" target="_blank" rel="noreferrer">Inspect the sample policy · page 1 ↗</a>
      <p id="trip-finding" role="status"></p><label><input id="confirm-evidence" type="checkbox" ${state.evidenceConfirmed?"checked":""}> Use these sample terms for my comparison</label></section>
      <section class="card"><h2>Does the flat already have cover?</h2><p>The insurer research assistant checked two public AXA pages. Its saved findings are available offline. Retrieved 20 November 2026.</p>
      <dl><dt>Shared household</dt><dd>AXA describes shared policies that cover named residents. Ask the flatmate for the schedule and confirm the address, names and dates with the insurer. The sample student’s inclusion is unknown. <a target="_blank" rel="noreferrer" href="https://www.axa.ch/en/privatkunden/blog/at-home/house-and-home/sharing-a-home.html">Sharing a home · Insurance ↗</a></dd>
      <dt>Damage to the rented room</dt><dd>AXA’s tenant liability example includes sudden damage to rented fixtures and excludes the tenant’s own furniture and ordinary wear. Keep liability and personal belongings as separate decisions. <a target="_blank" rel="noreferrer" href="https://www.axa.ch/en/private-customers/offers/property-living/personal-liability-insurance/tenant-liability-insurance.html">Tenant liability · Damage covered ↗</a></dd></dl>
      <label>Household contents<select id="room-decision"><option value="compare">Compare cover for my belongings</option><option value="defer" ${state.roomDecision==="defer"?"selected":""}>Ask my flatmate first · defer household quote</option></select></label><p id="room-finding" role="status"></p></section>
      <p><b>Health cover</b> · With state insurance from Italy (EHIC) and no Swiss job, the student may be eligible to apply to SVA Zurich for an exemption within three months of arrival. Only the authority decides. <a href="${sva}" target="_blank" rel="noreferrer">Official guidance ↗</a></p>
      <button>Build my semester comparison →</button></form>`;
  }
  function updateEvidenceFeedback() {
    app.querySelector("#trip-finding").textContent = tripFeedback();
    const deferred = state.roomDecision === "defer";
    let impact = deferred ? "Household will stay off your quote request. Ask for the flat’s policy schedule." : "Household will be included alongside liability.";
    if (state.arrival && state.departure > state.arrival) {
      const cost = premium("Separate","Household") * billingMonths();
      impact += ` At the sample category rate, household accounts for CHF ${cost} over this stay.`;
    }
    app.querySelector("#room-finding").textContent = impact;
  }
  function tripFits() {
    return state.tripDays > 0 && state.tripDays <= 30 && state.arrival >= sampleStart && state.departure <= sampleEnd && state.arrival < state.departure;
  }
  function tripFeedback() {
    if (!state.tripDays || !state.arrival || !state.departure || state.departure <= state.arrival) return "Enter a valid stay and trip length to check the sample.";
    if (tripFits()) return `A ${state.tripDays}-day leisure trip fits the duration limit. The policy period spans your stay. Confirming the terms leaves extra travel cover out of the starting comparison.`;
    return "Trip length or stay dates exceed the sample terms. Include travel in the comparison and verify the actual trip dates and benefits with the insurer.";
  }
  function intakeChoice(){
    return '<div class="intake-choices"><section class="card intake-card intake-form"><div class="sc-feature-icon">'+glyph('form')+'</div><p class="sc-section-kicker">SELF-GUIDED</p><h2>Fill in the form</h2><p>Go at your own pace. Follow-up questions adapt to your answers.</p><button type="button" id="show-intake">Fill in the form</button></section><section class="card intake-card intake-voice"><div class="sc-feature-icon">'+glyph("voice")+'</div><p class="sc-section-kicker">VOICE OR CHAT</p><h2>Talk to your adviser</h2><p>Use voice or chat, then bring your notes back to review in the form.</p><button type="button" class="line" id="intake-adviser">Open adviser</button></section></div>';
  }
  const extras={
    nationality:"Citizenship (optional)",originCountry:"Country you are moving from (optional)",cantonName:"Canton name",
    workCountry:"Other countries where you physically work",workStart:"First day of paid work during your stay",hours:"Hours per week with this employer",remoteWork:"Will you work remotely across a border?",workNote:"Work details or adviser notes",
    insurerCountry:"Country where you are insured",policyEnd:"When does your current cover end?",existingNote:"Existing cover or adviser notes",
    housing:"Where will you live?",householdCover:"Does the dwelling’s policy cover you?",plansTrip:"Are you planning leisure trips?",leisureDays:"Longest planned trip (days)",destination:"Destination or region",activities:"Activities or adviser notes"};
  const requiredDetails=new Set(["workCountry","cantonName","leisureDays"]);
  function extra(key,type="text",opts){
    const val=state.profile[key]||"",req=requiredDetails.has(key)?" required":"";
    let control;
    if(opts)control='<select name="'+key+'"'+req+'><option value="">Choose…</option>'+opts.map(x=>'<option '+(x===val?'selected':'')+'>'+x+'</option>').join("")+'</select>';
    else if(type==="textarea")control='<textarea name="'+key+'" maxlength="600" rows="2">'+escapeText(val)+'</textarea>';
    else control='<input name="'+key+'" type="'+type+'" value="'+escapeText(val)+'"'+(key==="hours"?' min="0" max="168" step="0.5"':key==="leisureDays"?' min="1" max="999" step="1"':'')+req+'>';
    return '<label>'+extras[key]+control+'</label>';
  }
  const section=(t,body)=>'<section class="card intake-group"><h2 class="sc-icon-heading">'+glyph({"Residence and paid work":"briefcase","Existing health cover":"shield","Housing and travel":"plane"}[t])+t+'</h2>'+body+'</section>';
  const when=(key,body)=>'<div class="grid intake-subgrid" data-intake="'+key+'" hidden>'+body+'</div>';
  function details() {
    return section("Residence and paid work", '<p class="muted">Use fictional details. Include jobs, internships and remote work.</p><div class="grid">'+extra("nationality")+extra("originCountry")+'</div>'+when("canton",extra("cantonName"))+when("paid",extra("workStart","date")+extra("hours","number")+extra("remoteWork","select",["Yes","No","Not sure"]))+when("foreign",extra("workCountry"))+extra("workNote","textarea"))
      +section("Existing health cover",when("policy",extra("insurerCountry")+extra("policyEnd","date"))+extra("existingNote","textarea"))
      +section("Housing and travel",'<div class="grid">'+extra("housing","select",["Shared flat","University housing","Own rental","Staying with family or friends","Not decided"])+extra("plansTrip","select",["Yes","No","Not sure"])+'</div>'+when("dwelling",extra("householdCover","select",["Yes, confirmed","No","Not sure"]))+when("trip",extra("leisureDays","number")+extra("destination"))+extra("activities","textarea"));
  }
  function syncIntake(){
    const flags=intake.visibility(state.profile);
    app.querySelectorAll("[data-intake]").forEach(node=>{
      node.hidden=!flags[node.dataset.intake];
      node.querySelectorAll("input,select,textarea").forEach(field=>field.disabled=node.hidden);
    });
  }
  function profile() {
    if (state.example) return semesterEvidence();
    if(!state.showIntake)return '<h1>How would you like to start?</h1><p class="lead">Both paths lead to a plan you review before comparing insurance.</p>'+intakeChoice();
    return `<h1>Your arrival profile</h1><button class="line intake-switch" type="button" id="intake-adviser">Talk to your adviser instead</button>${state.importMessage ? '<p class="card note" role="status">'+escapeText(state.importMessage)+'</p>' : ''}
${campus ? `<section class="card note"><h2>${state.imported ? "Enrolment details imported" : "Preview later integration · use your " + campus + " sample record?"}</h2><p>${state.imported ? "Review your details below and edit anything that has changed." : "Allow StudentCover to fill your given name, family name, email, date of birth, university and programme from the fictional enrolment record. You can also fill the form manually."}</p>${state.imported ? "" : '<button id="import">Allow sample import</button>'}</section>` : ""}
<form><h2>Applicant profile</h2><div class="card grid">${Object.entries(identity).map(([k,label])=>`<label>${label}<input name="${k}" required type="${k==="email"?"email":k==="birth"?"date":"text"}" value="${escapeText(state.profile[k])}"></label>`).join("")}${Object.entries(fields)
      .map(
        ([key, values]) =>
          `<label>${labels[key]}<select required name="${key}"><option value="">Choose…</option>${values.map((v) => `<option ${v === state.profile[key] ? "selected" : ""}>${v}</option>`).join("")}</select></label>`,
      )
      .join(
        "",
      )}<label>Arrival date<input required type="date" name="arrival" value="${state.arrival}"></label><label>Planned stay<select id="stay">${[6,12].map(m=>`<option value="${m}" ${state.months===m?"selected":""}>${m===6?"One semester":"Two semesters"} · ${m} months</option>`).join("")}</select></label><label>Departure date<input required type="date" name="departure" value="${escapeText(state.departure)}" aria-describedby="departure-help"><span class="muted" id="departure-help">Suggested from your arrival date. You can edit it directly.</span></label><label>Budget for this stay (CHF, optional)<input type="number" id="budget" min="1" step="1" value="${escapeText(state.budget)}"></label></div>${details()}${policyReview()}<fieldset><legend>Cover to compare</legend>${choices()}</fieldset><button>Compare my cover options →</button></form>`;
  }
  function reminder() {
    const arrival = new Date(state.arrival + "T12:00:00");
    if (!Number.isFinite(arrival.getTime())) return "";
    const end = new Date(arrival.getFullYear(), arrival.getMonth() + 4, 0, 12);
    end.setDate(Math.min(arrival.getDate(), end.getDate()));
    return (
      "<p>Planning reminder · " +
      end.toLocaleDateString("en-GB", { dateStyle: "long" }) +
      ". This marks three calendar months from your scenario arrival (the UZH fact sheet counts from arrival, the Federal Office of Public Health from taking up residence). Confirm the applicable date with the authority.</p>"
    );
  }
  const POLICY = {ehic:fields.policy[0], priv:fields.policy[1], none:fields.policy[2], unsure:fields.policy[3]};
  const eAdmin = "https://www.eadminportal.ch/svazh/ekvg/ekvg/form/#/wizard";
  const enrolProof = "Proof of enrolment or a copy of your valid student card";
  // Rule check against the published requirements (UZH fact sheet, FOPH, SVA Zurich). It informs; the authority decides.
  function worksInSwitzerland() { return intake.route(state.profile)==="swiss"; }
  function healthRoute() {
    const p = state.profile.policy,workRoute=intake.route(state.profile);
    if(workRoute==="coordinate") return {id:"coordinate",title:"Confirm which country is responsible for your cover",body:"Paid work abroad or cross-border remote work can change which rules apply. Confirm the places and dates of work with the competent authority or insurer before buying cover or relying on a student exemption.",docs:[]};
    if(workRoute==="unclear") return {id:"unsure",title:"Confirm your work plans first",body:"Where you physically work can change which rules apply. Confirm your work location before relying on an exemption.",docs:[]};
    if (p === POLICY.ehic && worksInSwitzerland()) return {id:"swiss", title:"You will probably need Swiss health insurance", body:"An EHIC or GHIC exemption is only for students who do not work. SVA counts any paid work, including part-time jobs, internships and doctorates. If you work, you need Swiss health insurance (regular or a package for international students), and your home insurer can refuse to pay claims. Students with an EHIC who live in Germany, Austria, Italy or France may be able to apply for an exemption while working (option right), after the employment contract has started and only for its duration.", docs:[]};
    if (p === POLICY.ehic) return {id:"ehic", title:"You may be able to apply for an exemption with your EHIC or GHIC", body:"You are insured by an EU/EFTA/UK state and do not work in Switzerland, so you can apply to the cantonal authority (SVA Zurich in the canton of Zurich) for an exemption from the Swiss obligation. If you later take any paid work, even part-time, the exemption no longer applies.", docs:[enrolProof, "Copy of your EHIC or GHIC"]};
    if (p === POLICY.priv) return {id:"private", title:"A private foreign policy is rarely accepted", body:"The authority accepts it only if it covers at least the Swiss basic standard with no gaps or restrictions, and your insurer must sign Form A. The UZH fact sheet says approvals are extremely rare and recommends a Swiss package for international students from the start. Travel insurance is not accepted.", docs:[enrolProof, "Form A, signed and stamped by your insurer", "Copy of your private policy or certificate"], alt:"Alternative: a Swiss package for international students. It also needs an exemption application, with proof of enrolment and a copy of the policy."};
    if (p === POLICY.none) return {id:"none", title:"You need Swiss health insurance", body:"You can choose regular Swiss basic insurance or a cheaper Swiss package for international students. Basic insurance is backdated to the day you entered Switzerland and insurers must accept you without a health check, so waiting does not save premiums. The UZH fact sheet advises waiting until you have arrived and registered with the residents’ registration office, which sends a letter (in German) explaining how to declare your cover.", docs:[], alt:"A package for international students needs an exemption application, with proof of enrolment and a copy of the policy."};
    return {id:"unsure", title:"First find out what cover you have", body:"Check whether you are insured by an EU/EFTA/UK state (EHIC or GHIC) or by a private insurer. Travel insurance does not count as cover while you live here.", docs:[]};
  }
  function exemptionChecklist() {
    const route = healthRoute();
    if (!["ehic","private"].includes(route.id)) return "";
    const list = route.docs.length ? "<ul>" + route.docs.map(d=>"<li>"+d+"</li>").join("") + "</ul>" : "";
    const city = "If you live in the city of Zurich, forward SVA’s confirmation of receipt to the residents’ registration office (bva-kv@zuerich.ch).";
    const help = campus === "University of Zurich" ? " Global Student Experience (incoming@int.uzh.ch) can help." : "";
    const stages = {
      prepare: ["Prepare your application", "<p>Gather these documents, then apply online within three months of arrival.</p>" + list, '<a href="' + eAdmin + '" target="_blank" rel="noreferrer">Open SVA’s online exemption application ↗</a><br><button data-exemption="pending">I applied with SVA Zurich</button>'],
      pending: ["Waiting for a decision", "<p>Check your inbox and spam folder: SVA may ask for more documents. Decisions can take weeks or months and cannot be predicted. " + city + "</p><p>Record the decision when you receive it directly from SVA Zurich.</p>", '<button data-exemption="approved">Record approval</button><button class="line" data-exemption="declined">Record refusal</button>'],
      approved: ["Approval recorded", "<p>Download and save the decision letter (PDF) now, because the link may expire. An exemption lasts three years and can be extended once by three years.</p>", ""],
      declined: ["Refusal recorded", "<p>React immediately: take out regular Swiss insurance or a Swiss package for international students. Basic insurance is backdated to your entry date." + help + "</p>", '<button id="compare-health">Compare health cover</button>']
    };
    const [title,detail,action] = stages[state.exemption];
    const hasHealthRequest = state.step === 3 && state.requests.some(r=>r.needs.includes("Health"));
    return `<section class="card"><h3>My exemption checklist</h3><p class="muted">Personal record · You apply directly with SVA Zurich.</p><strong>${title}</strong>${detail}${hasHealthRequest && state.exemption === "declined" ? '<button id="compare-health">View my health request</button>' : action}${state.exemption !== "prepare" ? '<button class="line" data-exemption="prepare">Reset checklist</button>' : ""}</section>`;
  }
  function guidance() {
    const route = healthRoute();
    const docs = route.docs.length ? `<p><b>Documents the authority asks for</b></p><ul>${route.docs.map(d=>"<li>"+d+"</li>").join("")}</ul>` : "";
    const alt = route.alt ? `<p>${route.alt}</p>` : "";
    const zurich = state.profile.home === "Zurich";
    const outside = zurich ? "" : "<p>You selected a residence outside Zurich. The procedure may differ: ask the municipality when you register, or the cantonal authority for your canton. The Federal Office of Public Health does not handle individual exemption requests.</p>";
    const deadline = "<p><b>Deadline:</b> the UZH fact sheet says to prove adequate cover within three months of arrival. If you miss it, the authorities assign a health insurance that is usually far more expensive.</p>";
    return `<section class="card note"><h2>${route.title}</h2><p>${route.body}</p>${docs}${alt}${outside}${deadline}<p class="muted">Rule check against the published requirements. It informs you and does not predict the authority’s decision.</p><a href="${sva}" target="_blank" rel="noreferrer">Check the official Zurich requirements ↗</a><details><summary>When should I check?</summary>${reminder()}</details>${zurich ? exemptionChecklist() : ""}</section>`;
  }
  // ---------- Arrival toolkit: four small rule-based demo tools (no backend, nothing leaves the browser) ----------
  const sampleLetter = "BEISPIEL (fiktiv) · Personenmeldeamt\nBetreff: Krankenversicherungspflicht\n\nSehr geehrte Frau Rossi\n\nSie haben sich am 01.09.2028 in unserer Gemeinde angemeldet. Alle Personen mit Wohnsitz in der Schweiz müssen innert drei Monaten nach der Anmeldung krankenversichert sein. Bitte weisen Sie Ihre Krankenversicherung über den folgenden Link nach: https://beispiel.example/nachweis\n\nWenn Sie eine Befreiung von der Versicherungspflicht beantragt haben, senden Sie uns die Eingangsbestätigung. Erfolgt kein Nachweis innert Frist, wird Ihnen von Amtes wegen ein Versicherer zugewiesen.\n\nFreundliche Grüsse";
  const glossary = [
    [/versicherungspflicht/i, "Krankenversicherungspflicht", "Obligation to have health insurance"],
    [/\bfrist\b|innert|innerhalb/i, "Frist / innert / innerhalb", "Deadline / within"],
    [/befreiung|befreit/i, "Befreiung", "Exemption from the obligation"],
    [/eingangsbest[äa]tigung/i, "Eingangsbestätigung", "Confirmation of receipt (of your application)"],
    [/zugewiesen|zuweisung|von amtes wegen/i, "zugewiesen / von Amtes wegen", "Assigned by the authority (an insurer is chosen for you)"],
    [/nachweis|nachweisen/i, "Nachweis / nachweisen", "Proof / to prove"],
    [/anmeldung|angemeldet/i, "Anmeldung / angemeldet", "Registration with the municipality"],
    [/wohnsitz/i, "Wohnsitz", "Place of residence"],
    [/mahnung/i, "Mahnung", "Reminder (act now)"],
    [/entscheid|verf[üu]gung/i, "Entscheid / Verfügung", "Official decision"],
    [/einsprache|beschwerde|rekurs/i, "Einsprache / Beschwerde", "Objection / appeal"],
    [/pr[äa]mie/i, "Prämie", "Premium"],
    [/krankenkasse|versicherer/i, "Krankenkasse / Versicherer", "Health insurer"]
  ];
  function decodeLetter(text) {
    const t = String(text || "").trim();
    if (!t) return '<p class="muted">Paste the letter text first, or use the fictional sample.</p>';
    const found = glossary.filter(([re]) => re.test(t));
    const dates = [...t.matchAll(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/g)].map(m => m[3] + "-" + m[2].padStart(2,"0") + "-" + m[1].padStart(2,"0")).filter(d => !Number.isNaN(Date.parse(d)));
    const todo = [];
    if (/versicherungspflicht/i.test(t)) todo.push("The letter is about the compulsory health insurance rule: everyone living in Switzerland must have cover.");
    if (/(drei|3)\s*monat/i.test(t)) {
      const start = dates[0] || state.arrival;
      todo.push(start ? "Deadline: three months. Counted from " + formatDate(start) + ", that is " + formatDate(addMonths(start, 3)) + ". Confirm the exact date with the sender." : "Deadline: three months. The start date is not in the text, so confirm it with the sender.");
    }
    if (/https?:\/\//i.test(t)) todo.push("The letter points to an online link for declaring your cover. Use only the link from the official letter and check the address before you enter personal data.");
    if (/befreiung/i.test(t) && /eingangsbest[äa]tigung/i.test(t)) todo.push("If you applied for an exemption, send the confirmation of receipt as the letter asks.");
    else if (/befreiung/i.test(t)) todo.push("An exemption is mentioned. If you qualify, see your exemption checklist.");
    if (/zugewiesen|zuweisung|von amtes wegen/i.test(t)) todo.push("If you do not provide proof in time, the authority assigns an insurer for you, which can be much more expensive.");
    if (/mahnung/i.test(t)) todo.push("This looks like a reminder, so act now.");
    if (/einsprache|beschwerde|rekurs/i.test(t)) todo.push("An objection or appeal is mentioned. Check the deadline stated in the letter.");
    if (!todo.length) todo.push("I did not recognise a health-insurance request in this text. Paste the whole letter or ask the sender.");
    const terms = found.length ? `<h4>Terms explained</h4><dl class="record">${found.map(([,de,en]) => `<div><dt>${de}</dt><dd>${en}</dd></div>`).join("")}</dl>` : "";
    return `<h4>What you need to do</h4><ul>${todo.map(x => "<li>" + escapeText(x) + "</li>").join("")}</ul>${terms}<p class="muted">Rule-based glossary, not a legal translation. A full version would read a photo of the letter and quote the lines it relies on. Confirm anything important with the sender.</p>`;
  }

  function coverCheck() {
    const r = healthRoute(), c = state.tools;
    const missing = r.docs.filter(d => !c.docs[d] && !(d === enrolProof && state.wallet));
    if (c.travelOnly) return {level:"red", tag:"Stop", head:"Travel insurance is not accepted", why:["Travel insurance does not count as cover while you live in Switzerland."], docsLeft:0};
    if(r.id==="coordinate") return {level:"grey",tag:"Check",head:r.title,why:[r.body],docsLeft:0};
    if (r.id === "swiss") return {level:"red", tag:"Stop", head:"An exemption is not available while you work", why:["SVA counts paid work, including internships and doctorates, so an EHIC or GHIC exemption does not apply.", "Plan Swiss health insurance, or ask SVA about the option right if you live in Germany, Austria, Italy or France."], docsLeft:0};
    if (r.id === "none" || r.id === "unsure") return {level:"grey", tag:"Info", head:"Nothing to check yet", why:[r.id === "none" ? "You have no current cover. Choose Swiss basic insurance or a package for international students." : "Choose your type of cover in the profile first."], docsLeft:0};
    if (r.id === "ehic") return missing.length
      ? {level:"amber", tag:"Check", head:"Documents still missing", why:["Tick each document once you have it."], docsLeft:missing.length}
      : {level:"green", tag:"Ready", head:"Your pack is ready to submit", why:["Apply online with SVA within three months of arrival. The authority decides."], docsLeft:0};
    const why = [];
    let level = "amber", head = missing.length ? "Not ready to submit" : "Pack complete, approval still unlikely";
    if (c.standard === "gaps") { level = "red"; head = "Unlikely to be accepted"; why.push("The authority needs cover with no gaps or restrictions compared with Swiss basic insurance."); }
    else if (c.standard === "unknown") why.push("Ask your insurer to confirm in Form A that your cover matches Swiss basic insurance.");
    if (missing.length) why.push("Missing: " + missing.join("; ") + ".");
    why.push("Even with a complete pack, the UZH fact sheet says approvals are extremely rare. A Swiss package for international students is the safer route.");
    return {level, tag: level === "red" ? "Stop" : "Check", head, why, docsLeft:missing.length};
  }
  function checkOutput() {
    const r = healthRoute(), k = coverCheck();
    const done = r.docs.length - k.docsLeft;
    const progress = r.docs.length && !state.tools.travelOnly && !["swiss","none","unsure"].includes(r.id) ? `<p class="muted">${done} of ${r.docs.length} documents ready</p>` : "";
    return `<div class="light ${k.level}"><b>${k.tag}</b><span>${k.head}</span></div><ul>${k.why.map(x => "<li>" + x + "</li>").join("")}</ul>${progress}<p class="muted">Readiness check against the published requirements. It does not predict the authority’s decision.</p>`;
  }

  const lifeEvents = {
    job: ["I start a paid job, internship or part-time work", "<p>An EHIC or GHIC exemption no longer applies once you work, and your home insurer can refuse to pay claims. You need Swiss health insurance (regular or a package for international students).</p><p>Students with an EHIC who live in Germany, Austria, Italy or France may apply for an exemption while working (option right). Apply to SVA after the contract has started. It lasts only for the employment, and you need a new application for study only when it ends.</p>"],
    phd: ["I start a doctorate", "<p>SVA counts doctorates as gainful employment, so an EHIC exemption is not available. Plan Swiss insurance, or ask SVA about the option right if you live in Germany, Austria, Italy or France.</p>"],
    canton: ["I move to another canton", "<p>The procedure may differ outside the city of Zurich. Ask the municipality when you register, or the cantonal authority of the canton where you live. The Federal Office of Public Health does not handle individual requests.</p>"],
    refused: ["My exemption was refused", "<p>React immediately. Take out regular Swiss insurance or a package for international students. Basic insurance is backdated to the day you entered Switzerland and insurers must accept you without a health check, so you do not lose cover while you decide.</p>"],
    expiring: ["My exemption is about to expire", "<p>An exemption lasts three years and can be extended by another three. After that, Swiss insurance is mandatory. Check the dates in your decision letter and plan the extension in time.</p>"],
    extend: ["I extend my stay", "<p>Check that the dates in your exemption decision and in your policy or EHIC still cover your new stay, and plan for the three-year limit on exemptions.</p>"]
  };
  function eventOutput() {
    const e = lifeEvents[state.tools.event];
    return e ? e[1] + '<p class="muted">Rule-based summary of the published requirements. Confirm your case with the authority.</p>' : '<p class="muted">Choose an event to see what changes.</p>';
  }

  const scenarios = {gp:["A few GP visits and prescriptions", 400, 0], er:["Emergency room visit with tests", 900, 0], leg:["Broken leg with 3 hospital days", 6000, 3]};
  const franchises = [300, 500, 1000, 1500, 2000, 2500];
  const chf = n => "CHF " + Math.round(n).toLocaleString("en-CH");
  function simOutput() {
    const s = state.tools, cost = Math.max(0, Number(s.cost) || 0), days = Math.max(0, Number(s.days) || 0);
    const hospital = s.under25 ? 0 : 15 * days;
    const rows = franchises.map(f => {
      const share = Math.min(Math.max(cost - f, 0) * 0.1, 700);
      return `<tr><th scope="row">${chf(f)}</th><td>${chf(Math.min(cost, f) + share + hospital)}</td><td>${chf(f + 700 + hospital)}</td></tr>`;
    }).join("");
    return `<div class="compare-scroll"><table class="sim"><caption>What you would pay yourself for ${chf(cost)} of treatment${hospital ? " plus " + chf(hospital) + " hospital contribution" : ""}</caption><thead><tr><th scope="col">Franchise (deductible)</th><th scope="col">Your cost in this case</th><th scope="col">Worst case in a year</th></tr></thead><tbody>${rows}</tbody></table></div><p class="muted">After the franchise you pay 10% of treatment costs, up to CHF 700 per year. Hospital stays cost CHF 15 per day, except for students under 25. Dental treatment is not covered. Treatment costs here are illustrative inputs, and the franchise levels are typical adult levels, so check the current ones. A higher franchise lowers the premium by an amount that depends on the insurer, so compare that saving with the extra risk.</p>`;
  }

  function toolkit() {
    const T = state.tools, route = healthRoute();
    const open = k => T.open[k] ? "open" : "";
    const events = '<option value="">Choose an event…</option>' + Object.entries(lifeEvents).map(([k,[label]]) => `<option value="${k}" ${T.event === k ? "selected" : ""}>${label}</option>`).join("");
    const docs = route.docs.map((d,i) => { const auto = d === enrolProof && state.wallet; return `<label><input type="checkbox" data-doc="${i}" ${(T.docs[d] || auto) ? "checked" : ""} ${auto ? "disabled" : ""}> ${d}${auto ? ' <span class="muted">(from your certificate)</span>' : ""}</label>`; }).join("");
    const standard = route.id === "private" ? `<label>Your cover compared with Swiss basic insurance<select id="check-standard"><option value="unknown" ${T.standard === "unknown" ? "selected" : ""}>Not sure</option><option value="ok" ${T.standard === "ok" ? "selected" : ""}>Matches (my insurer confirms it)</option><option value="gaps" ${T.standard === "gaps" ? "selected" : ""}>Has gaps or limits</option></select></label>` : "";
    const scen = Object.entries(scenarios).map(([k,[label]]) => `<option value="${k}" ${T.scenario === k ? "selected" : ""}>${label}</option>`).join("");
    return `<section class="toolkit" aria-label="Arrival toolkit"><h2>Arrival toolkit</h2><p class="muted">Four small tools for the health-insurance steps. They are rule-based demos that run in your browser.</p>
      <details class="card tool" data-tool="letter" ${open("letter")}><summary><strong>Decode a German letter</strong></summary>
        <p>The residents’ registration office sends a letter in German about declaring your health cover. Paste its text to see what it asks and by when.</p>
        <textarea id="letter-text" rows="8" aria-label="Letter text">${escapeText(T.letter)}</textarea>
        <p><button type="button" id="letter-decode">Explain this letter</button><button type="button" class="line" id="letter-sample">Use a fictional sample letter</button></p>
        <div id="letter-out" role="status">${T.letterRun ? decodeLetter(T.letter) : ""}</div></details>
      <details class="card tool" data-tool="check" ${open("check")}><summary><strong>Will my cover be accepted?</strong></summary>
        <p>${route.title}.</p>
        <label><input type="checkbox" id="check-travel" ${T.travelOnly ? "checked" : ""}> My only cover is a travel policy</label>${standard}${docs ? "<p><b>Documents I have</b></p>" + docs : ""}
        <div id="check-out" role="status">${checkOutput()}</div></details>
      <details class="card tool" data-tool="events" ${open("events")}><summary><strong>What changes if my situation changes?</strong></summary>
        <label>Event<select id="event-select">${events}</select></label><div id="event-out" role="status">${eventOutput()}</div></details>
      <details class="card tool" data-tool="sim" ${open("sim")}><summary><strong>Franchise simulator</strong></summary>
        <div class="grid"><label>Case<select id="sim-scenario">${scen}</select></label><label>Treatment cost (CHF)<input type="number" id="sim-cost" min="0" step="100" value="${T.cost}"></label><label>Hospital days<input type="number" id="sim-days" min="0" step="1" value="${T.days}"></label></div>
        <label><input type="checkbox" id="sim-under25" ${T.under25 ? "checked" : ""}> I am under 25</label>
        <div id="sim-out" role="status">${simOutput()}</div></details></section>`;
  }

  // ---------- Enrolment certificate wallet, selective sharing and application pack ----------
  // The certificate is a signed credential (see backend/src/credential.js). The student keeps it in the app (no wallet app needed,
  // because international students have no Swiss e-ID before arrival); each recipient only receives the fields the student shares.
  const claimLabels = {givenName:"Given name", familyName:"Family name", dateOfBirth:"Date of birth", institution:"University", programme:"Programme", enrolmentStatus:"Enrolment status", studyEnd:"Study period ends", matriculationNumber:"Student number", nationality:"Nationality", homeAddress:"Home address"};
  const recipients = {
    // Both recipients need identity, enrolment and study period (SVA for the proof of enrolment, an insurer for the student package and the
    // age-based premium). The student number, nationality and home address are in the certificate but are asked for by neither.
    sva: {name:"SVA Zurich (exemption application)", need:["givenName","familyName","dateOfBirth","institution","enrolmentStatus","studyEnd"], optional:["programme"]},
    insurer: {name:"An insurer (quote request)", need:["givenName","familyName","dateOfBirth","institution","enrolmentStatus","studyEnd"], optional:["programme"]}
  };
  async function setWallet(token) {
    const r = await SCAPI.verify(token);
    if (!r.valid) return false;
    state.wallet = {token, claims:r.claims, issuer:r.issuer, exp:r.expires};
    state.share.result = null; state.share.tamper = null; state.share.token = "";
    return true;
  }
  async function loadWallet() {
    if (!window.SCAPI) return;
    let token = "";
    const m = /(?:^|[#&])wallet=([^&]+)/.exec(location.hash);
    if (m) {
      token = decodeURIComponent(m[1]);
      history.replaceState(null, "", location.pathname + location.search);
      try { sessionStorage.setItem("sc.wallet", token); } catch (err) { /* storage may be blocked */ }
    } else {
      try { token = sessionStorage.getItem("sc.wallet") || ""; } catch (err) { /* storage may be blocked */ }
    }
    if (token) await setWallet(token);
  }
  function walletCard() {
    const w = state.wallet;
    if (!w) return `<section class="card" id="wallet-card"><h3>Your enrolment certificate</h3><p>Not added yet. In your university portal, choose “Get my certificate”. The university issues a signed certificate to you, and you decide which fields each recipient sees.</p><button type="button" id="wallet-demo">Use a demo certificate</button><p id="wallet-msg" role="status" class="muted"></p><p class="muted">Demo only. In a real setup the university issues it after logging you in, and you keep it in the app, by email or as a QR code. No Swiss e-ID or wallet app is needed.</p></section>`;
    const rows = Object.entries(claimLabels).filter(([k]) => k in w.claims).map(([k,l]) => `<div><dt>${l}</dt><dd>${escapeText(w.claims[k])}</dd></div>`).join("");
    return `<section class="card" id="wallet-card"><h3>Your enrolment certificate</h3><p><span class="badge">Verified</span> Signed by ${escapeText(w.issuer)} · valid until ${formatDate(new Date(w.exp * 1000).toISOString().slice(0,10))}</p><dl class="record">${rows}</dl><div id="wallet-share">${sharePanel()}</div></section>`;
  }
  function sharePanel() {
    const S = state.share, r = recipients[S.recipient];
    const all = Object.keys(state.wallet.claims);
    const need = r.need.filter(k => all.includes(k)), opt = r.optional.filter(k => all.includes(k));
    const notAsked = all.filter(k => !need.includes(k) && !opt.includes(k));
    const boxes = need.map(k => `<label><input type="checkbox" checked disabled> ${claimLabels[k]} <span class="muted">(required)</span></label>`).join("")
      + opt.map(k => `<label><input type="checkbox" data-share="${k}" ${S.optional[k] ? "checked" : ""}> ${claimLabels[k]} <span class="muted">(optional)</span></label>`).join("");
    return `<h4>Share with</h4><label>Recipient<select id="share-recipient">${Object.entries(recipients).map(([k,v]) => `<option value="${k}" ${S.recipient === k ? "selected" : ""}>${v.name}</option>`).join("")}</select></label><div class="checks">${boxes}</div>${notAsked.length ? `<p class="muted">Not requested and never sent: ${notAsked.map(k => claimLabels[k]).join(", ")}.</p>` : ""}<p><button type="button" id="share-create">Share these fields</button></p><div id="share-out" role="status">${shareOutput()}</div>`;
  }
  function verifyList(list) {
    return `<ul class="verify">${list.map(c => `<li class="${c.ok ? "ok" : "bad"}">${c.ok ? "✓" : "✗"} ${c.label}</li>`).join("")}</ul>`;
  }
  function shareOutput() {
    const S = state.share, R = S.result;
    if (!R) return "";
    const rows = Object.entries(R.claims).map(([k,v]) => `<div><dt>${claimLabels[k] || k}</dt><dd>${escapeText(v)}</dd></div>`).join("");
    return `<h4>What ${recipients[S.recipient].name.split(" (")[0]} receives</h4><dl class="record">${rows}</dl><p class="muted">${R.hidden} signed field${R.hidden === 1 ? " stays" : "s stay"} hidden from the recipient.</p><h4>Their checks</h4>${verifyList(R.checks)}<p><button type="button" class="line" id="share-tamper">Try to tamper with it</button></p>${S.tamper ? `<h4>After tampering</h4>${verifyList(S.tamper.checks)}` : ""}`;
  }

  function packDocs() {
    const r = healthRoute();
    if (r.docs.length) return r.docs;
    if (r.id === "none") return [enrolProof, "Copy of your Swiss student-package policy"];
    return [];
  }
  function applicantName() {
    const c = state.wallet ? state.wallet.claims : {};
    return [c.givenName || state.profile.first, c.familyName || state.profile.last].filter(Boolean).join(" ");
  }
  function mailtoDraft() {
    const name = applicantName();
    const body = "Dear Sir or Madam,\n\nI have applied to SVA Zurich for an exemption from the compulsory health insurance. SVA’s confirmation of receipt is attached.\n\nName: " + (name || "[your name]") + "\nArrival in Switzerland: " + formatDate(state.arrival) + "\n\nKind regards\n" + name;
    return "mailto:bva-kv@zuerich.ch?subject=" + encodeURIComponent("Exemption application submitted: confirmation of receipt") + "&body=" + encodeURIComponent(body);
  }
  function icsText() {
    const day = iso => iso.replace(/-/g, "");
    const next = iso => { const t = new Date(iso + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0,10); };
    const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0,15) + "Z";
    const event = (uid, date, title, desc, alarms) => ["BEGIN:VEVENT", "UID:" + uid + "@studentcover.demo", "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + day(date), "DTEND;VALUE=DATE:" + day(next(date)), "SUMMARY:" + title, "DESCRIPTION:" + desc]
      .concat(...alarms.map(a => ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + title, "TRIGGER:-P" + a + "D", "END:VALARM"]), ["END:VEVENT"]);
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//StudentCover demo//EN", "CALSCALE:GREGORIAN"]
      .concat(event("deadline-" + state.arrival, addMonths(state.arrival, 3), "Health insurance: prove your cover (3-month deadline)", "Apply for the exemption or take out Swiss cover. Confirm the exact date with the authority.", [30, 7]))
      .concat(state.departure ? event("review-" + state.departure, state.departure, "Review insurance before you leave", "Check cancellation and end-of-stay steps for your policies.", [14]) : [])
      .concat(["END:VCALENDAR"]);
    return lines.join("\r\n") + "\r\n";
  }
  function sheetHtml() {
    const r = healthRoute(), S = state.share;
    const docs = packDocs().map(d => "<li>" + escapeText(d) + ": " + (d === enrolProof ? (state.wallet ? "verified certificate attached" : "missing") : "you add this file in SVA’s online form") + "</li>").join("");
    const shared = S.result ? "Shared with " + escapeText(recipients[S.recipient].name) + ": " + Object.keys(S.result.claims).map(k => escapeText(claimLabels[k] || k)).join(", ") + "." : "No certificate fields shared yet.";
    return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Application cover sheet (demo)</title><body style="font:16px/1.5 Arial,sans-serif;max-width:680px;margin:40px auto;padding:0 20px"><h1>Application cover sheet</h1><p><b>Demo document.</b> Prepared by StudentCover. You submit the application yourself, and the authority decides.</p><h2>Applicant</h2><p>${escapeText(applicantName() || "Not entered")}<br>Arrival: ${formatDate(state.arrival)}<br>Planned departure: ${state.departure ? formatDate(state.departure) : "not entered"}</p><h2>Situation</h2><p>${escapeText(r.title)}</p><h2>Documents</h2><ul>${docs}</ul><h2>Deadline</h2><p>${formatDate(addMonths(state.arrival, 3))} (three months after arrival; confirm with the authority).</p><h2>Consent record</h2><p>${shared}</p></body></html>`;
  }
  function download(name, type, text) {
    const url = URL.createObjectURL(new Blob([text], {type}));
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function packSection() {
    const r = healthRoute(), docs = packDocs();
    if (!docs.length || !state.arrival) return `<section class="card"><h3>Prepare my application</h3><p class="muted">${r.id === "swiss" ? "No exemption application is expected for your situation. Plan Swiss health insurance instead." : "Choose your type of cover and arrival date in the profile to prepare a pack."}</p></section>`;
    const items = docs.map(d => d === enrolProof
      ? (state.wallet ? `<li class="ok">✓ ${d}: your verified certificate is attached</li>` : `<li class="bad">✗ ${d}: add your enrolment certificate above</li>`)
      : `<li>◻ ${d}: you add this file in SVA’s online form</li>`).join("");
    return `<section class="card" id="pack-card"><h3>Prepare my application</h3><p>StudentCover assembles the pack. You submit it yourself, and the authority decides.</p><ul class="verify">${items}</ul><p><b>Deadline:</b> ${formatDate(addMonths(state.arrival, 3))} (three months after arrival; confirm with the authority).</p><p><button type="button" id="pack-ics">Download calendar reminders (.ics)</button><a class="button-link" id="pack-mail" href="${mailtoDraft()}">Email draft for the registration office</a><button type="button" class="line" id="pack-sheet">Download cover sheet</button></p><p class="muted">The email draft is for residents of the city of Zurich: after you apply, you forward SVA’s confirmation of receipt to the residents’ registration office.</p></section>`;
  }
  function autopilot() {
    return `<section class="autopilot" aria-label="Arrival autopilot"><h2>Arrival autopilot</h2><p class="muted">The university issues a signed certificate to you. You choose what each recipient sees, and StudentCover prepares the paperwork. In this demo the wallet is part of the page. In production it would be your own app, and StudentCover would only see what you present.</p>${walletCard()}${packSection()}</section>`;
  }

  function policyFinding() {
    if (!state.sampleFound) return "Add the sample contract or review your own policy in the profile.";
    if (!state.evidenceConfirmed) return "Check the sample policy facts in your arrival profile.";
    const overlapStart = state.arrival > sampleStart ? state.arrival : sampleStart;
    const overlapEnd = state.departure < sampleEnd ? state.departure : sampleEnd;
    if (overlapEnd < overlapStart) return "The sample travel policy period falls outside your stay.";
    const gap = overlapStart > state.arrival || overlapEnd < state.departure;
    return `Eligible leisure trips · ${formatDate(overlapStart)} to ${formatDate(overlapEnd)}. ${gap ? "Some of your stay falls outside the policy period. " : ""}Each trip has a 30-day limit. Relocation costs and routine medical treatment are excluded.`;
  }
  function semesterPlan() {
    const hasHealthRequest = state.requests.some(request=>request.needs.includes("Health"));
    const health = state.exemption === "declined"
      ? hasHealthRequest ? "Refusal recorded · Health quote request added" : "Refusal recorded · Review health cover"
      : state.exemption === "approved" ? "Approval recorded · Check the dates in your decision letter"
      : state.exemption === "pending" ? "Waiting for the authority’s decision" : "Review the official health-insurance guidance";
    return `<section class="card semester-plan" aria-label="Semester coverage plan">
      <div class="stay-dates"><div><small>ARRIVAL</small><strong>${formatDate(state.arrival)}</strong></div><div><small>DEPARTURE</small><strong>${formatDate(state.departure)}</strong></div></div>
      <p class="muted">${billingMonths()} billable months in this estimate</p>
      <dl><dt>Existing cover</dt><dd>${policyFinding()}</dd><dt>Health insurance</dt><dd>${health}</dd>
      <dt>${state.step===3 ? "Cover in this request" : "Shopping for"}</dt><dd>${state.needs.join(", ") || "No new cover selected"}</dd></dl>
    </section>`;
  }
  function assistantChecks() {
    return [
      { name:"Profile assistant", source:state.imported ? state.campus+" sample enrolment and your edits" : "Your arrival profile",
        check:()=>`Checked your arrival and departure dates. The estimate uses ${billingMonths()} billable months.` },
      { name:"Policy assistant", source:state.sampleFound ? "Sample travel policy · page 1" : "Contract review",
        check:policyFinding },
      { name:"Health assistant", source:"Your profile and recorded exemption status",
        check:()=>state.profile.home !== "Zurich" ? "Check with the canton where you live." : state.exemption === "declined" ? "Refusal recorded. Review your decision letter and compare health cover." : healthRoute().title + ". Rule check against the published requirements, not a prediction of the decision." },
      { name:"Offer assistant", source:"Three fictional plans in the demo catalogue",
        check:()=>state.needs.length ? `Checked ${Object.keys(plans).length} plans for ${state.needs.join(", ")}. ${state.budget ? "Applied your CHF "+state.budget+" budget to the recommendation." : "Used your selected preference to rank the plans."}` : "Choose a coverage category to compare offers." },
    ];
  }
  function assistantEntry({name,source,check}) {
    return `<li><strong>${name}</strong><span class="muted">${source}</span><p>${check()}</p></li>`;
  }
  function assistantPanel() {
    return `<details class="card assistants"><summary>Inspect the checks behind this comparison</summary>
      <ol>${assistantChecks().map(assistantEntry).join("")}</ol><p>Calculated in this browser using your choices and the sample catalogue.</p></details>`;
  }
  function applicantFields() {
    return {...Object.fromEntries([...Object.keys(identity),"school","level","home"].map(k=>[k,state.profile[k]])),arrival:state.arrival,departure:state.departure};
  }
  function receipt(request) {
    if (state.example) return `<section class="card note"><h2>Your sharing receipt</h2><p>You approved a simulated quote request. No data was sent and no payment was taken.</p>${request.recipients.map(r=>`<h3>${r.name} · ${r.categories.join(" + ")}</h3><dl class="record">${recordList(r.fields)}</dl>`).join("")}
      <p>${plans[request.route].name} · CHF ${request.cost} estimated for this request.</p></section>`;
    return `<details class="card"><summary><strong>View submission receipt</strong></summary>
      <p>Demo sharing approved on ${new Date(request.approvedAt).toLocaleString("en-GB")}. ${plans[request.route].name} · Estimated stay total CHF ${request.cost}.</p>
      ${request.recipients.map(({name,categories})=>`<p><b>${name}</b> · ${categories.join(", ")}</p>`).join("")}
      <h3>Applicant fields approved for sharing</h3><dl class="record">${recordList(request.applicant)}</dl>
    </details>`;
  }
  function matchPlan(routes) {
    // All candidates must cover the same basket. Break ties by premium.
    const score = route => {
      if (state.priority === "contact") return providers(route).length;
      if (state.priority === "deductible") return plans[route].deductible;
      return total(route);
    };
    const withinBudget = routes.filter(route=>!state.budget || stayCost(route)<=Number(state.budget));
    const ranked = [...(withinBudget.length ? withinBudget : routes)].sort((a,b)=>score(a)-score(b) || total(a)-total(b));
    const best = ranked[0];
    const reason = state.priority === "contact"
      ? `${providers(best).length} insurer contact for the selected cover. Among plans with that few contacts, this has the lowest premium.`
      : state.priority === "deductible"
        ? `CHF ${plans[best].deductible} per optional-cover claim, the lowest deductible among the plans considered. The premium is CHF ${total(best)} per month.`
        : `CHF ${total(best)} per month, the lowest premium among the plans considered. You would deal with ${providers(best).length} insurer${providers(best).length === 1 ? "" : "s"}.`;
    return `<section class="card note recommendation"><label>What matters most to you?<select id="priority">${[["price","Lowest monthly premium"],["contact","Fewest insurer contacts"],["deductible","Lowest optional-cover deductible"]].filter(([key])=>key!=="deductible" || state.needs.some(k=>k!=="Health")).map(([key,label])=>`<option value="${key}" ${key===state.priority?"selected":""}>${label}</option>`).join("")}</select></label><h2>${plans[best].name} · CHF ${stayCost(best)} for your stay</h2><p>${reason}</p>${state.budget ? `<p>${withinBudget.length ? "Fits your CHF "+state.budget+" budget for this request." : "All sample plans exceed your CHF "+state.budget+" budget for this request."}</p>` : ""}<p>${state.needs.some(k=>k!=="Health") ? "Optional-cover deductible CHF "+plans[best].deductible+" per claim. " : ""}Sample estimate. Confirm the available term and cancellation conditions with the insurer.</p><button data-route="${best}">Review this plan →</button></section>`;
  }
  function coverageNote(){
    if (!state.excluded.length) return "";
    return `<p class="decision-note">Left out after your contract review: <strong>${state.excluded.join(", ")}</strong>. You can still add this cover to the comparison.</p>`;
  }
  function stayCost(route) { return total(route)*billingMonths() + (state.supplement ? 0 : 5*Math.ceil(billingMonths()/6)); }
  function offers() {
    if (!state.needs.length)
      return `<section class="card note"><h2>No new quote selected</h2><p>No premium or service fee is estimated. You can keep your follow-up list without sharing any fields.</p>${state.example ? '<button id="finish-plan">Finish without a quote →</button>' : ""}</section>`;
    const routes = Object.keys(plans);
    const row = (label, cells) => `<tr><th scope="row">${label}</th>${cells.map(c=>`<td>${c}</td>`).join("")}</tr>`;
    const hasOptional = state.needs.some(k=>k !== "Health");
    if (!hasOptional && state.priority === "deductible") state.priority = "price";
    return `${matchPlan(routes)}<div class="compare-scroll" tabindex="0" aria-label="Insurance bundle comparison"><table class="matrix"><caption>Plan names appear across the top. Each coverage row shows the fictional insurance company and its monthly premium.</caption><thead><tr><th scope="col">Compare plans</th>${routes.map(r=>`<th scope="col">${plans[r].name}</th>`).join("")}</tr></thead><tbody>
    ${row("Monthly premium",routes.map(r=>`<strong class="amount">CHF ${total(r)}</strong>`))}
    ${row("Total for "+billingMonths()+" months"+(state.supplement?" (additional)":" incl. service fee"),routes.map(r=>"CHF "+stayCost(r)))}
    ${state.needs.map(k=>row(k,routes.map(r=>`${carrier(r,k)}<br>CHF ${premium(r,k)}/mo`))).join("")}
    ${hasOptional ? row("Optional cover deductible",routes.map(r=>"CHF "+plans[r].deductible+" / claim"))+row("Optional cover limit",routes.map(r=>"CHF "+plans[r].limit.toLocaleString("en-CH")+" / claim")) : ""}
    ${row("Insurer requests",routes.map(r=>providers(r).length))}
    ${row("Your choice",routes.map(r=>`<button data-route="${r}" aria-label="Choose ${plans[r].name}">Choose plan</button>`))}
    </tbody></table></div><p class="muted">Estimates round each started month up to a full month. ${state.supplement ? "Your existing service fee covers this additional request." : "They include one CHF 5 service fee per semester."} Monthly prices are sample premiums. Optional covers exclude intentional damage.</p>${state.needs.includes("Health") ? `<p class="muted">Basic health insurance gives the same benefits at every insurer, so compare premium, insurance model and franchise (deductible). After the franchise you pay 10% of treatment costs, up to CHF 700 per year, plus CHF 15 per hospital day (not for students under 25). Dental treatment is not covered. The UZH fact sheet advises applying only after you arrive and register.</p>` : ""}`;
  }
  function intakeSummary(){
    if(state.example)return "";
    const p=state.profile, relevant=intake.visibility(p);
    const rows=[
      [labels.work,p.work],
      ["Other work locations",relevant.foreign&&p.workCountry],
      ["Existing health cover",p.policy],
      ["Reported coverage end",relevant.policy&&p.policyEnd],
      ["Shared policy",relevant.dwelling&&p.householdCover],
      ["Longest leisure trip",relevant.trip&&p.leisureDays?p.leisureDays+" days":p.plansTrip==="No"?"None planned":""]
    ].filter(([,v])=>v);
    const hints=[];
    if(relevant.policy&&p.policyEnd&&state.departure&&p.policyEnd<state.departure) hints.push("Your reported policy ends before your planned departure. Confirm the remaining dates before relying on your cover.");
    if(relevant.dwelling&&p.householdCover!=="Yes, confirmed")hints.push("Ask who the dwelling’s policy actually covers before adding household insurance.");
    return '<details class="card"><summary>Review your intake answers</summary><dl class="record">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+escapeText(v)+'</dd></div>').join("")+'</dl>'+hints.map(text=>'<p>'+text+'</p>').join("")+'</details>';
  }
  function compare() {
    if (state.supplement) return `<h1>Compare health cover</h1>${semesterPlan()}${assistantPanel()}<p>Separate follow-up request · Your earlier applications remain in your dashboard. Your existing semester service fee also covers this request.</p><section id="offers">${offers()}</section><button id="return-dashboard" class="line">Return to my requests</button>`;
    const summary = state.example ? `<section class="card semester-plan"><h2>${formatDate(state.arrival)} – ${formatDate(state.departure)}</h2><p>${state.evidenceConfirmed ? tripFeedback() : "Travel terms unconfirmed. Review the policy before relying on it."}</p><p>${state.roomDecision === "defer" ? "Follow up with the flatmate about shared household cover." : "Check whether the flat already covers your belongings before buying."} Health exemption remains a separate decision for SVA Zurich.</p></section>` : semesterPlan();
    return `<h1>Your semester coverage plan</h1><button class="line" data-back>Review starting assumptions</button>${summary}${intakeSummary()}${!state.example && !state.supplement ? '<section class="card planner-request-entry"><h2>Ready for your next health-insurance step?</h2><p>Prepare an exemption enquiry or ask a basic health insurer how to apply. Your comparison stays here.</p><button type="button" id="open-next-request">Prepare a health-insurance request</button></section>' : ""}${assistantPanel()}<fieldset><legend>Included categories</legend>${choices()}</fieldset><div id="coverage-note">${coverageNote()}</div><section id="offers" aria-live="polite">${offers()}</section>${guidance()}${autopilot()}${toolkit()}`;
  }
  function exampleReview() {
    const demoEmail = "exchange.student@example.org";
    return `<p class="context">Quote request · Local simulation</p><h1>Approve your request</h1>
      <p class="lead">${plans[state.route].name} · CHF ${stayCost(state.route)} for this stay</p>
      <p>Check each recipient and approve its fields below. Each receives its own categories. The university, your flatmate and SVA Zurich receive nothing.</p>
      <form id="approval">${campus ? `<details><summary>Preview optional university email reuse</summary><p>A later university integration could provide a contact field with permission. The pilot welcome link contains no email.</p><button type="button" class="line" id="reuse-email">Use sample enrolment email · maria.rossi@example.org</button></details>` : ""}<label>Reply email (fictional example)<input required type="email" id="reply-email" value="${escapeText(state.profile.email || demoEmail)}"></label>
      ${providers(state.route).map((name,i)=>`<fieldset><legend>${name}</legend><p>${state.needs.filter(k=>carrier(state.route,k)===name).join(" + ")} · ${formatDate(state.arrival)} to ${formatDate(state.departure)}</p>
      <label><input type="checkbox" name="include-campus-${i}"> Include university for a student-rate enquiry (${campus || "University of Zurich"})</label>
      <label><input required type="checkbox" name="approve-${i}"> Approve reply email, stay dates, selected categories and any field I included for this insurer</label></fieldset>`).join("")}
      <button>Record demo request →</button></form><button data-back class="line">Back to comparison</button>`;
  }
  function review() {
    if (state.example) return exampleReview();
    return `<h1>Review your request</h1><section class="card"><h2>${plans[state.route].name}</h2><p>${state.needs.join(" + ")}</p><p>CHF ${total(state.route)} per month in sample premiums. Estimated cost for ${billingMonths()} billable months: CHF ${stayCost(state.route)}. ${state.supplement ? "Your semester fee is already included in the original request." : "Includes the semester service fee."}</p><h3>Who receives which request?</h3>${providers(
      state.route,
    )
      .map(
        (p) =>
          `<p><b>${p}</b> · ${state.needs.filter((k) => carrier(state.route,k) === p).join(", ")}</p>`,
      )
      .join(
        "",
      )}<h3>Applicant details reused for ${providers(state.route).length} insurer request(s)</h3><dl class="record">${recordList(applicantFields())}</dl><p>Each listed insurer would receive these same applicant details and only its own coverage categories. Your contract file stays in the browser.</p><label><input id="consent" type="checkbox"> I agree to simulate sharing these fields with the listed insurers.</label><button id="submit" disabled>Send demo request</button></section><button class="line" data-back>Back to comparison</button>`;
  }
  function policyDetails(provider,categories,price) {
    const id = "SC-DEMO-" + (state.activeRequest+1) + "-" + String(providers(state.route).indexOf(provider)+1).padStart(3,"0");
    const rows = [["Reference",id],["Policyholder",(state.profile.first ? state.profile.first+" "+state.profile.last : state.profile.email)],["Insurer",provider],["Plan",plans[state.route].name],["Cover",categories.join(", ")],["Premium","CHF "+price+" per month"],["Starts",state.arrival],["End-of-stay cover review",formatDate(state.departure)],["Claims contact","Claims desk at "+provider+" · "+id]];
    const summary = "STUDENTCOVER • FICTIONAL POLICY SUMMARY\n\n" + rows.map(([k,v])=>k+": "+v).join("\n");
    return `<details><summary>Policy details and claims contact</summary><dl class="record">${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${escapeText(v)}</dd></div>`).join("")}</dl><a download="${id}.txt" href="data:text/plain;charset=utf-8,${encodeURIComponent(summary)}">Download demo policy summary</a></details>`;
  }
  function tracker() {
    if (!state.requests.length) return `<h1>Your semester follow-ups</h1><section class="card note"><h2>No quote requested · CHF 0</h2><p>No recipient or fields approved. You can return to the comparison whenever you want to request cover during this session.</p></section><p>${state.evidenceConfirmed ? policyFinding() : "Check your existing travel policy."}</p><p>Confirm who and what the flat’s policy covers. Ask SVA Zurich about your health cover.</p><button id="resume-comparison">Return to comparison</button>`;
    const cards = providers(state.route).map((provider) => {
      const categories = state.needs.filter((k) => carrier(state.route,k) === provider);
      const price = categories.reduce((sum,k) => sum + premium(state.route,k), 0);
      const stage = state.replies[provider] || "submitted";
      const workflow = {
        submitted: ["Submitted", `<p>${provider} is reviewing your demo request.</p><button class="line" data-event="request" data-provider="${provider}">Simulate insurer asking for start date</button>`],
        requested: ["Action needed", `<p>${provider} asks: “Should the quote start on your planned arrival date, ${state.arrival}?”</p><button data-event="confirm" data-provider="${provider}">Confirm start date</button>`],
        confirmed: ["Start date confirmed", `<p>You confirmed ${state.arrival}. The insurer can now prepare your quote.</p><button class="line" data-event="quote" data-provider="${provider}">Simulate insurer issuing quote</button>`],
        quoted: ["Quote ready", `<p>Sample quote for cover starting ${state.arrival}: CHF ${price} per month. This quotation provides no active coverage.</p><button data-event="accept" data-provider="${provider}">Accept sample quote</button>`],
        accepted: ["Awaiting policy", `<p>You accepted the quote. ${provider} still needs to issue the sample policy.</p><button class="line" data-event="issue" data-provider="${provider}">Simulate policy issuance</button>`],
        issued: ["Policy issued", policyDetails(provider,categories,price)],
      };
      const [status, action] = workflow[stage];
      return `<section class="card"><span class="sc-status-chip" data-stage="${stage}">${glyph(stage==="issued"?"shield":stage==="requested"?"flag":stage==="quoted"?"review":"clock")}${status}</span><h2>${provider}</h2><p>${categories.join(", ")} · Sample quotation request</p>${action}</section>`;
    });
    const count = providers(state.route).length;
    const issued = Object.values(state.replies).filter(s=>s==="issued").length;
    const switcher = state.requests.length > 1 ? `<label>View request<select id="request-switch">${state.requests.map((r,i)=>`<option value="${i}" ${i===state.activeRequest?"selected":""}>Request ${i+1} · ${r.needs.join(" + ")}</option>`).join("")}</select></label>` : "";
    return `<h1>Your requests and next steps</h1>${switcher}${receipt(state.requests[state.activeRequest])}${state.example ? `<p><b>Your next steps</b> · Check your health status with SVA Zurich.${state.roomDecision==="defer" ? " Ask the flatmate for the household policy schedule." : ""} Review each insurer’s terms when its quote arrives.</p>` : semesterPlan()}<p>${issued} of ${count} sample policies issued · ${plans[state.route].name}</p>${cards.join("")}${guidance()}`;
  }
  function openRequest(index) {
    state.activeRequest = index;
    Object.assign(state,state.requests[index]);
    state.supplement = false;
    go(3);
  }
  const views = [profile, compare, review, tracker];
  function render() {
    document.querySelector("#campus-return").href = "../portal/index.html" + (campus ? "?campus=" + origin : "");
    document.querySelector("#steps").innerHTML = ["Welcome", ...(state.example ? ["Existing cover", "Semester comparison", "Sharing permissions", "Requests and next steps"] : steps)]
      .map(
        (s,i)=>`<li ${i===state.step+1?'aria-current="step"':""}><span class="sc-nav-icon">${glyph(["home","profile","shield","review","inbox"][i])}</span><span class="sc-nav-label">${s}</span><span class="sc-nav-state" aria-hidden="true">${i<state.step+1?glyph("check"):i+1}</span></li>`,
      )
      .join("");
    app.innerHTML = state.step === -1 ? welcome() : views[state.step]();
    if(state.step>=0)app.insertAdjacentHTML("afterbegin", '<div class="sc-progress"><span>Step '+(state.step+2)+' of 5</span><progress max="5" value="'+(state.step+2)+'" aria-label="Current planner step"></progress></div>');
    if (state.example && state.step === 0) updateEvidenceFeedback();
    syncIntake();
  }
  window.addEventListener("planner-home", event => {
    resumeRoom = event.detail || "";
    go(-1);
  });
  window.addEventListener("popstate", event => {
    const match = event.state?.studentCoverGeneration === generation;
    const step = event.state?.studentCoverStep;
    if (document.getElementById("adviser-room")?.open) document.getElementById("adviser-room").close();
    go(match && Number.isInteger(step) && step >= -1 && step < views.length ? step : -1, true);
  });
  document.querySelector("#studentcover-home").addEventListener("click",e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();resumeRoom="";go(-1);
  });
  function go(step, revisit=false) {
    if (step === -1 && state.step >= 0) resumeStep = state.step;
    if (!revisit && state.step !== step) history.pushState({studentCoverStep:step, studentCoverGeneration:generation}, "");
    state.step = step;
    if (step >= 0) resumeStep = step;
    render();
    window.scrollTo(0, 0);
    const h = app.querySelector("h1");
    h.tabIndex = -1;
    h.focus();
  }
  app.addEventListener("input", (event) => {
    const field = event.target;
    if(state.step===0&&!state.example&&field.name&&(Object.hasOwn(identity,field.name)||Object.hasOwn(fields,field.name)||Object.hasOwn(extras,field.name))){
      state.profile[field.name]=field.value;
      if(field.tagName==="SELECT")syncIntake();
    }
    if (field.id === "reply-email") app.querySelectorAll("[name^=approve-]").forEach(box=>box.checked=false);
    if (field.id === "trip-days") state.tripDays = Number(field.value);
    if (field.name === "departure") state.customDeparture = true;
    if (field.name === "arrival" || field.name === "departure") updateDeparture(field.form);
    if (state.example && state.step === 0) updateEvidenceFeedback();
  });
  app.addEventListener("change", (e) => {
    const t = e.target;
    if (t.name?.startsWith("include-campus-")) t.closest("fieldset").querySelector("[required]").checked = false;
    if (t.id === "room-decision") { state.roomDecision = t.value; updateEvidenceFeedback(); return; }
    if (t.id === "stay") {
      state.months = Number(t.value);
      state.customDeparture = false;
      updateDeparture(t.form);
      return;
    }
    if (t.id === "budget") { state.budget = t.value; return; }
    if (t.id === "confirm-evidence") { state.evidenceConfirmed = t.checked; return; }
    if (t.name === "arrival" || t.name === "departure") {
      if (t.name === "departure") state.customDeparture = true;
      updateDeparture(t.form);
      return;
    }
    if (t.id === "request-switch") { openRequest(Number(t.value)); return; }
    if (t.id === "priority") {
      state.priority = t.value;
      document.querySelector("#offers").innerHTML = offers();
      document.querySelector("#priority").focus();
      return;
    }
    if (t.id === "policy-photo") { displayPhoto(t.files[0]); return; }
    if (t.id === "existing-category") { document.querySelector("#exclude-cover").disabled = !t.value; return; }
    if (t.dataset.need) {
      state.needs = t.checked
        ? [...state.needs, t.dataset.need]
        : state.needs.filter((k) => k !== t.dataset.need);
      if (t.checked) state.excluded = state.excluded.filter(k=>k !== t.dataset.need);
      if (state.step === 1) {
        document.querySelector("#offers").innerHTML = offers();
        document.querySelector("#coverage-note").innerHTML = coverageNote();
        if (!state.example) document.querySelector(".semester-plan").outerHTML = semesterPlan();
        document.querySelector(".assistants").outerHTML = assistantPanel();
      }
      {
        const select = document.querySelector("#existing-category");
        if (select) {
          select.replaceChildren(new Option("Choose a category…", ""), ...state.needs.map(k=>new Option(k,k)));
          document.querySelector("#exclude-cover").disabled = true;
        }
      }
    } else if (t.name) { state.profile[t.name]=t.value; syncIntake(); }
    else if (t.id === "consent")
      document.querySelector("#submit").disabled = !t.checked;
  });
  app.addEventListener("submit", (e) => {
    e.preventDefault();
    if (e.target.id === "approval") {
      state.profile.email = e.target.querySelector("#reply-email").value;
      const recipients = providers(state.route).map((name,i)=>{
        const fields = {email:state.profile.email,arrival:state.arrival,departure:state.departure};
        if (e.target.elements["include-campus-"+i].checked) fields.school = campus || "University of Zurich";
        return {name,fields,categories:state.needs.filter(k=>carrier(state.route,k)===name)};
      });
      state.requests.push({needs:[...state.needs],route:state.route,replies:{},approvedAt:new Date().toISOString(),cost:stayCost(state.route),recipients});
      openRequest(state.requests.length-1);
      return;
    }
    updateDeparture(e.target);
    if (!e.target.reportValidity()) return;
    if (state.example) {
      state.needs = ["Liability"];
      if (state.roomDecision === "compare") state.needs.push("Household");
      if (!state.evidenceConfirmed || !tripFits()) state.needs.push("Travel");
      state.excluded = state.needs.includes("Travel") ? [] : ["Travel"];
    }
    go(1);
  });
  app.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.exemption) { state.exemption = t.dataset.exemption; render(); return; }
    if (t.id === "return-dashboard") { openRequest(state.activeRequest); return; }
    if (t.id === "compare-health") {
      if (state.step === 3) {
        const existing = state.requests.findIndex(r=>r.needs.includes("Health"));
        if (existing >= 0) { openRequest(existing); return; }
        state.supplement = true;
        state.needs = ["Health"];
        state.replies = {};
      } else if (!state.needs.includes("Health")) state.needs.push("Health");
      state.excluded = state.excluded.filter(k=>k!=="Health");
      go(1);
      return;
    }
    if (t.id === "load-sample") {
      clearPhoto();
      state.sampleFound = true;
      render();
      document.querySelector("#confirm-evidence").focus();
      return;
    }
    if (t.id === "reuse-email") {
      app.querySelector("#reply-email").value = enrolmentRecord().email;
      app.querySelector("#reply-email").dispatchEvent(new Event("input",{bubbles:true}));
      app.querySelector("#reply-email").focus();
      return;
    }
    if (t.id === "finish-plan") { go(3); return; }
    if (t.id === "resume-comparison") { go(1); return; }
    if (t.id === "example") {
      state.example = true;
      state.profile = {home:"Zurich",policy:fields.policy[0],work:"No paid work"};
      state.arrival = "2028-09-01";
      state.departure = "2029-03-01";
      state.customDeparture = true;
      state.sampleFound = true;
      go(0);
      return;
    }
    if (t.id === "resume-planner") { go(Math.max(0,resumeStep)); return; }
    if (t.id === "resume-adviser") { document.querySelector("#open-adviser").click(); return; }
    if (t.id === "resume-workspace") {
      if (resumeRoom === "request") openHealthRequest();
      else document.querySelector("#open-adviser").click();
      return;
    }
    if (t.id === "launch") { go(0); return; }
    if(t.id==="show-intake"){ state.showIntake=true; go(0); return; }
    if(t.id==="open-next-request") { openHealthRequest(); return; }
    if(t.id==="intake-adviser"){ document.querySelector("#open-adviser").click();return; }
    if (t.id === "close-photo") {
      clearPhoto();
      render();
    } else if (t.id === "exclude-cover") {
      const category = document.querySelector("#existing-category").value;
      if (!state.needs.includes(category)) return;
      state.needs = state.needs.filter(k=>k !== category);
      state.excluded.push(category);
      render();
      document.querySelector("#photo-message").textContent = category + " removed from the cover you will compare.";
    } else if (t.id === "import") {
      state.imported = true;
      Object.assign(state.profile, enrolmentRecord());
      render();
    } else if (t.dataset.event && state.step === 3) {
      const next = { submitted: ["request","requested"], requested: ["confirm","confirmed"], confirmed: ["quote","quoted"], quoted: ["accept","accepted"], accepted: ["issue","issued"] };
      const provider = t.dataset.provider;
      const transition = next[state.replies[provider] || "submitted"];
      if (!providers(state.route).includes(provider) || transition?.[0] !== t.dataset.event) return;
      state.replies[provider] = transition[1];
      render();
      const update = {requested:"Action needed: the sample insurer asks for a start date.", quoted:"Your sample quote is ready to review.", issued:"Your sample policy is ready to review."}[transition[1]];
      if (update) document.dispatchEvent(new CustomEvent("studentcover-demo-update",{detail:update}));
    } else if (t.dataset.route) {
      state.route = t.dataset.route;
      go(2);
    } else if (t.hasAttribute("data-back")) go(state.step - 1);
    else if (t.id === "submit" && document.querySelector("#consent").checked) {
      state.requests.push({
        needs:[...state.needs], route:state.route, replies:state.replies,
        approvedAt:new Date().toISOString(), cost:stayCost(state.route), applicant:applicantFields(),
        recipients:providers(state.route).map(name=>({name,categories:state.needs.filter(category=>carrier(state.route,category)===name)}))
      });
      openRequest(state.requests.length-1);
    }
  });
  // ---- arrival toolkit listeners (inputs have ids only, so the profile handlers ignore them) ----
  const setOut = (id, html) => { const el = document.querySelector(id); if (el) el.innerHTML = html; };
  app.addEventListener("toggle", (e) => {
    const d = e.target;
    if (d.matches && d.matches("details[data-tool]")) state.tools.open[d.dataset.tool] = d.open;
  }, true);
  app.addEventListener("input", (e) => {
    const t = e.target, T = state.tools;
    if (t.id === "letter-text") { T.letter = t.value; T.letterRun = false; setOut("#letter-out", ""); }
    if (t.id === "sim-cost") { T.cost = t.value; setOut("#sim-out", simOutput()); }
    if (t.id === "sim-days") { T.days = t.value; setOut("#sim-out", simOutput()); }
  });
  app.addEventListener("change", (e) => {
    const t = e.target, T = state.tools;
    if (t.id === "check-travel") { T.travelOnly = t.checked; setOut("#check-out", checkOutput()); }
    if (t.id === "check-standard") { T.standard = t.value; setOut("#check-out", checkOutput()); }
    if (t.dataset && t.dataset.doc !== undefined) { T.docs[healthRoute().docs[Number(t.dataset.doc)]] = t.checked; setOut("#check-out", checkOutput()); }
    if (t.id === "event-select") { T.event = t.value; setOut("#event-out", eventOutput()); }
    if (t.id === "sim-under25") { T.under25 = t.checked; setOut("#sim-out", simOutput()); }
    if (t.id === "sim-scenario") {
      const [, cost, days] = scenarios[t.value];
      Object.assign(T, {scenario:t.value, cost, days});
      document.querySelector("#sim-cost").value = cost;
      document.querySelector("#sim-days").value = days;
      setOut("#sim-out", simOutput());
    }
  });
  app.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.id === "letter-sample") { state.tools.letter = sampleLetter; document.querySelector("#letter-text").value = sampleLetter; }
    if (t.id === "letter-sample" || t.id === "letter-decode") { state.tools.letterRun = true; setOut("#letter-out", decodeLetter(state.tools.letter)); }
  });
  // ---- wallet, sharing and application pack listeners ----
  app.addEventListener("change", (e) => {
    const t = e.target, S = state.share;
    if (t.id === "share-recipient") { S.recipient = t.value; S.result = null; S.tamper = null; setOut("#wallet-share", sharePanel()); }
    if (t.dataset && t.dataset.share) { S.optional[t.dataset.share] = t.checked; S.result = null; S.tamper = null; setOut("#share-out", ""); }
  });
  app.addEventListener("click", async (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    const S = state.share;
    if (t.id === "wallet-demo") {
      try {
        const isUZH = campus !== "ETH Zurich";
        const token = await SCAPI.issue({givenName:"Maria", familyName:"Rossi", dateOfBirth:"2004-05-16", matriculationNumber:"99-123-456", nationality:"Italian", homeAddress:"Via Roma 12, 20121 Milano", institution: campus || "University of Zurich", programme: isUZH ? "Exchange" : "Master", enrolmentStatus:"Enrolled", studyEnd: state.departure || "2029-02-28"});
        if (await setWallet(token)) { try { sessionStorage.setItem("sc.wallet", token); } catch (err) { /* storage may be blocked */ } render(); }
      } catch (err) { setOut("#wallet-msg", "This browser blocks the cryptography the demo needs. Open the page over https or from localhost."); }
    }
    if (t.id === "share-create") {
      const r = recipients[S.recipient];
      const names = r.need.concat(r.optional.filter(k => S.optional[k])).filter(k => k in state.wallet.claims);
      S.token = SCAPI.subset(state.wallet.token, names);
      S.result = await SCAPI.verify(S.token);
      S.tamper = null;
      setOut("#share-out", shareOutput());
    }
    if (t.id === "share-tamper" && S.token) { S.tamper = await SCAPI.verify(SCAPI.tamper(S.token)); setOut("#share-out", shareOutput()); }
    if (t.id === "pack-ics") download("studentcover-reminders.ics", "text/calendar", icsText());
    if (t.id === "pack-sheet") download("studentcover-application-cover-sheet.html", "text/html", sheetHtml());
  });
  document.querySelector("#reset").onclick = () => {
    window.dispatchEvent(new Event("planner-reset-room"));
    try {
      for (const key of Object.keys(sessionStorage)) {
        if (key === "sc.wallet" || key === "studentcover.adviser.nicolas" || key.startsWith("studentcover.partnerSandbox.v1")) sessionStorage.removeItem(key);
      }
      localStorage.removeItem("studentcover.adviser.v1");
    } catch {}
    clearPhoto();
    state = fresh(); resumeStep = -1; resumeRoom = ""; adviserOpened = false; generation++;
    history.replaceState({studentCoverStep:-1, studentCoverGeneration:generation}, "");
    go(-1,true);
  };
  render();
  loadWallet().then(() => { if (state.wallet) render(); });
}
studentCover();
