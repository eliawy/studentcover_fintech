window.StudentCoverPartner = (() => {
  const find = id => document.getElementById(id);
  const form = find("partner-form"), panel = find("partner-handoff");
  if (!form || !panel) return { show() {}, clear() {}, selectCase() {} };
  const status = find("partner-status"), consent = form.elements.approved, submit = find("partner-submit");
  const refresh = find("partner-refresh"), preview = find("partner-preview"), proof = find("partner-proof");
  const reset = find("partner-reset"), docs = find("partner-documents"), timeline = find("partner-timeline");
  const baseKey = "studentcover.partnerSandbox.v1";
  const names = { received: "Received", action_required: "Action required", under_review: "Under review" };
  const fieldNames = ["recipient", "cover", "work", "enrolment"];
  let scope = "default", id = "", key = "", pending = false, epoch = 0, timer = 0, receipt = null, prefilled = false;
  const storageKey = () => baseKey + (scope === "default" ? "" : "." + scope);
  function restoreId() { try { id = sessionStorage.getItem(storageKey()) || ""; } catch {} }
  restoreId();
  function lock() {
    const frozen = pending || Boolean(id);
    for (const e of form.querySelectorAll("select,input")) e.disabled = frozen;
    submit.disabled = frozen || !consent.checked;
    refresh.hidden = !id; refresh.disabled = pending;
    reset.hidden = !id; reset.disabled = pending;
    proof.hidden = receipt?.requestedEvidence !== "demo-enrolment"; proof.disabled = pending;
  }
  function previewForm(open) {
    form.hidden = !open;
    preview.setAttribute("aria-expanded", String(open));
    preview.textContent = open ? "Hide request preview" : id ? "See fields that were sent" : "Preview what would be sent";
  }
  function addLine(parent, title, detail) {
    const row = document.createElement("li"), name = document.createElement("strong");
    name.textContent = title; row.append(name, document.createTextNode(detail)); parent.append(row);
  }
  function renderDocuments() {
    docs.replaceChildren();
    const cover = form.elements.cover.value;
    const isCantonal = form.elements.recipient.value === "canton";
    const existing = { "foreign-statutory": scope === "nicolas" ? "German statutory health cover" : "Foreign statutory health cover", "foreign-private": "Foreign private health cover", swiss: "Swiss health cover", unknown: "Current health cover" };
    addLine(docs, existing[cover], cover === "unknown" ? "Not confirmed. Check the policy before relying on it." : "Reported only. Dates and coverage in Switzerland still need verification.");
    addLine(docs, "Proof of enrolment", receipt?.evidence === "demo-enrolment" ? "Sample marker recorded by the demo partner. No PDF uploaded." : form.elements.enrolment.value === "available" ? "Marked available, not attached." : "Missing from this demo request.");
    addLine(docs, isCantonal ? "Exemption decision" : "New policy", isCantonal ? "Not granted. Receipt does not change your obligations." : "Not issued. Receipt does not start cover.");
  }
  function setReceipt(next) {
    if (next.mode !== "sandbox" || !names[next.status]) throw new Error("Unexpected partner response.");
    receipt = next; id = next.id;
    try { sessionStorage.setItem(storageKey(), id); } catch {}
    for (const k of fieldNames) if (next.submittedFields?.[k]) form.elements[k].value = next.submittedFields[k];
    status.textContent = names[next.status] + " · " + next.recipientName + " · Reference " + id.slice(0, 8).toUpperCase() + ". " + next.reply;
    timeline.replaceChildren();
    for (const event of next.events || []) {
      const time = new Date(event.at);
      addLine(timeline, names[event.status] || "Update", Number.isNaN(+time) ? "" : time.toLocaleString([], { dateStyle: "short", timeStyle: "short" }));
    }
    timeline.hidden = !timeline.children.length;
    renderDocuments();
    previewForm(!form.hidden);
    clearTimeout(timer);
    if (next.status === "received") timer = setTimeout(update, 4400);
  }
  async function call(url, options) {
    const response = await fetch(url, { cache: "no-store", ...options });
    let data;
    try { data = await response.json(); } catch { data = {}; }
    if (!response.ok) throw Object.assign(new Error(data.error || "Demo partner unavailable."), { status: response.status });
    return data;
  }
  function post(body) { return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }; }
  async function update() {
    if (!id || pending || panel.hidden) return;
    const token = epoch; pending = true; lock();
    try {
      const next = await call("/api/partner-sandbox/" + encodeURIComponent(id));
      if (token === epoch) setReceipt(next);
    } catch (error) {
      if (token !== epoch) return;
      if (error.status === 404) { eraseReceipt(); timeline.replaceChildren(); timeline.hidden = true; }
      status.textContent = error.status === 404 ? "This demo receipt expired or the server restarted. Preview a new enquiry to try again." : error.status ? error.message : "Could not reach the local demo partner. Try refreshing.";
      renderDocuments();
    } finally { if (token === epoch) { pending = false; lock(); } }
  }
  function eraseReceipt() {
    clearTimeout(timer); id = ""; key = ""; receipt = null; consent.checked = false;
    try { sessionStorage.removeItem(storageKey()); } catch {}
  }
  function clearView() {
    epoch++; pending = false; prefilled = false; clearTimeout(timer);
    receipt = null; id = ""; key = "";
    form.reset(); timeline.replaceChildren(); timeline.hidden = true; status.textContent = "";
    panel.hidden = true; previewForm(false); lock();
  }
  preview.onclick = () => previewForm(form.hidden);
  form.addEventListener("input", event => {
    if (!pending && !id) {
      if (event.target.tagName === "SELECT") { consent.checked = false; key = ""; }
      renderDocuments(); lock();
    }
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!consent.checked || pending || id) return;
    const token = epoch;
    key ||= crypto.randomUUID();
    const body = Object.fromEntries(fieldNames.map(k => [k, form.elements[k].value]));
    pending = true; lock();
    status.textContent = "Sending the reviewed sample fields…";
    try {
      const next = await call("/api/partner-sandbox", post({ ...body, key, approved: true }));
      if (token === epoch) { previewForm(false); setReceipt(next); }
    } catch (error) {
      if (token === epoch) status.textContent = error.status === 404 ? "The local server is running an older version. Restart npm start, then retry." : error.status ? error.message : "Could not reach the local demo partner. Retry without creating a duplicate request.";
    } finally { if (token === epoch) { pending = false; lock(); } }
  });
  proof.onclick = async () => {
    if (!id || pending || receipt?.requestedEvidence !== "demo-enrolment") return;
    const token = epoch; pending = true; lock();
    try {
      const next = await call("/api/partner-sandbox/" + encodeURIComponent(id) + "/evidence", post({ approved: true, evidence: "demo-enrolment" }));
      if (token === epoch) setReceipt(next);
    } catch (error) {
      if (token === epoch) status.textContent = error.status ? error.message : "Could not send the sample marker. Try again.";
    } finally { if (token === epoch) { pending = false; lock(); } }
  };
  refresh.onclick = update;
  reset.onclick = () => {
    if (pending) return;
    epoch++; eraseReceipt(); timeline.replaceChildren(); timeline.hidden = true;
    status.textContent = "Ready to review a new sample request.";
    renderDocuments(); previewForm(true); lock();
  };
  lock();
  return {
    selectCase(isNicolas) {
      const next = isNicolas ? "nicolas" : "default";
      if (scope === next) return;
      clearView(); scope = next; restoreId();
    },
    show(state) {
      panel.hidden = false;
      if (!prefilled && !id) {
        const work = String(state?.work || "");
        if (/^No paid work reported$/i.test(work)) form.elements.work.value = "no";
        else if (/^Paid work in Italy only — confirmation needed$/i.test(work)) form.elements.work.value = "abroad";
        else if (/^Swiss employment(?: —| from )/i.test(work)) form.elements.work.value = "switzerland";
        else form.elements.work.value = "unknown";
        if (/^german statutory health insurance$/i.test(state?.existing || "")) form.elements.cover.value = "foreign-statutory";
        prefilled = true;
      }
      renderDocuments(); lock(); if (id) update();
    },
    clear() { eraseReceipt(); clearView(); }
  };
})();
