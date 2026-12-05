window.StudentCoverPartner = (() => {
  const find = id => document.getElementById(id);
  const form = find("partner-form"), panel = find("partner-handoff");
  if (!form || !panel) return { show() {}, clear() {}, selectCase() {} };
  const status = find("partner-status"), updateBox = find("partner-update"), sign = find("partner-sign"), submit = find("partner-submit");
  const refresh = find("partner-refresh"), preview = find("partner-preview"), proof = find("partner-proof");
  const reset = find("partner-reset"), docs = find("partner-documents"), timeline = find("partner-timeline");
  const notification = find("partner-notification");
  const notificationTitle = find("partner-notification-title"), notificationText = find("partner-notification-text");
  const presenter = find("partner-presenter"), reviewerLink = find("partner-open-reviewer");
  function renderPresenter(next) {
    const enabled = next?.status === "under_review" && /^[0-9a-f-]{36}$/.test(next.reviewerKey || "");
    presenter.hidden = !enabled;
    if (enabled) reviewerLink.href = new URL("reviewer.html#" + next.reviewerKey, location.href).href;
    else { reviewerLink.removeAttribute("href"); presenter.open = false; }
  }
  find("partner-copy-reviewer").onclick = async () => {
    if (!reviewerLink.hasAttribute("href")) return;
    try { await navigator.clipboard.writeText(reviewerLink.href); find("partner-copy-feedback").textContent = "Reviewer link copied."; }
    catch { find("partner-copy-feedback").textContent = "Copy the link from the reviewer window instead."; }
  };
  const baseKey = "studentcover.partnerSandbox.v1";
  const names = { received: "Received", action_required: "Action required", under_review: "Under review", decision_available: "Decision available" };
  const packets = window.StudentCoverPacket;
  const institutions = packets.institutions;
  const pdfDialog = find("partner-pdf-dialog"), pdfFrame = find("partner-pdf-frame");
  const confirmBox = find("partner-send-confirm"), confirmSend = find("partner-confirm-send"), sendError = find("partner-send-error");
  let reviewed = false, signed = false, pdfUrl = "", submitted = false, packetDate = new Date();
  function confirmStep(show) {
    confirmBox.hidden = !show;
    find("partner-pdf-buttons").hidden = show;
    sendError.hidden = true;
    if (show) find("partner-send-heading").focus();
  }
  const readFields = () => {
    const fields = Object.fromEntries(fieldNames.map(k => [k, form.elements[k].value]));
    if (fields.recipient !== "canton") fields.enrolment = "not-ready";
    return fields;
  };
  const enrolmentDialog = find("enrolment-dialog"), enrolmentFrame = find("enrolment-frame");
  const enrolmentChoice = find("enrolment-choice"), enrolmentAttach = find("enrolment-attach");
  const enrolmentDownload = find("enrolment-download"), enrolmentError = find("enrolment-error");
  let enrolmentUrl = "", enrolmentIntent = "draft", enrolmentReturn;
  function openEnrolment(mode, trigger) {
    if (pending) return;
    enrolmentIntent = mode; enrolmentReturn = trigger;
    enrolmentChoice.checked = mode === "view";
    enrolmentError.hidden = true;
    enrolmentAttach.hidden = mode === "view";
    enrolmentAttach.disabled = true;
    enrolmentAttach.textContent = mode === "reply" ? "Upload sample" : "Attach sample";
    find("enrolment-context").textContent = mode === "reply"
      ? "This adds the sample to the demo case reply. Nothing is sent externally."
      : mode === "view" ? "This fictional PDF does not verify enrolment."
      : "This adds the sample to your draft. Review the updated request PDF before sending.";
    enrolmentDialog.showModal();
    if (mode === "view") previewEnrolment();
    enrolmentChoice.focus();
  }
  function previewEnrolment() {
    if (enrolmentUrl) URL.revokeObjectURL(enrolmentUrl);
    enrolmentUrl = URL.createObjectURL(new Blob([packets.enrolmentPdf(isNicolasScope())], {type:"application/pdf"}));
    enrolmentFrame.src = enrolmentUrl;
    enrolmentDownload.href = enrolmentUrl;
    enrolmentDownload.download = packets.enrolmentSample.name;
    enrolmentFrame.hidden = enrolmentDownload.hidden = false;
    find("enrolment-preview-placeholder").hidden = true;
    enrolmentAttach.disabled = false;
  }
  enrolmentChoice.onchange = () => { if (enrolmentChoice.checked) previewEnrolment(); };
  find("enrolment-cancel").onclick = () => enrolmentDialog.close();
  enrolmentDialog.addEventListener("cancel", event => { if (pending) event.preventDefault(); });
  enrolmentDialog.addEventListener("close", () => {
    if (enrolmentDialog.open) return;
    enrolmentFrame.hidden = enrolmentDownload.hidden = true;
    enrolmentFrame.removeAttribute("src");
    enrolmentDownload.removeAttribute("href");
    find("enrolment-preview-placeholder").hidden = false;
    if (enrolmentUrl) URL.revokeObjectURL(enrolmentUrl);
    enrolmentUrl = "";
    if (enrolmentReturn?.isConnected && !enrolmentReturn.hidden && !enrolmentReturn.disabled) enrolmentReturn.focus();
    else (find("partner-enrolment-row-action") || find("partner-update-title")).focus();
  });
  function cacheDraft() {
    try { sessionStorage.setItem(storageKey() + ".draft", JSON.stringify(readFields())); } catch {}
  }
  enrolmentAttach.onclick = async () => {
    if (!enrolmentDialog.open || !enrolmentChoice.checked || !enrolmentUrl || pending || enrolmentIntent === "view") return;
    if (enrolmentIntent === "reply") { await submitProof(); return; }
    if (id || form.elements.recipient.value !== "canton") return;
    form.elements.enrolment.value = "sample-attached";
    resetSignature();
    if (submitted) { key = ""; submitted = false; }
    pdfLink(); cacheDraft(); renderDocuments(); lock();
    enrolmentDialog.close();
  };
  function pdfLink() {
    key ||= crypto.randomUUID();
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    const request = packets.packet(readFields(), key, isNicolasScope(), signed, receipt?.mailbox, receipt?.receipt ? new Date(receipt.receipt) : packetDate);
    pdfUrl = URL.createObjectURL(new Blob([packets.pdf(request)], { type: "application/pdf" }));
    find("partner-mailbox-address").textContent = request.mailbox;
    find("partner-pdf-download").href = pdfUrl;
    find("partner-pdf-download").download = signed ? "studentcover-request-signed.pdf" : "studentcover-request-draft.pdf";
    return request;
  }
  function resetSignature() {
    reviewed = false; signed = false;
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    pdfUrl = "";
    find("partner-pdf-download").removeAttribute("href");
    find("partner-sign-state").textContent = "Apply the fictional signature, then review the signed PDF.";
  }
  function showPdf(packet) {
    find("partner-pdf-summary").textContent = "To " + packet.institution.name + " · " + packet.signature;
    pdfFrame.src = pdfUrl;
  }
  find("partner-pdf-preview").onclick = () => {
    confirmStep(false);
    showPdf(pdfLink());
    pdfDialog.showModal();
    reviewed = true;
    if (!signed) find("partner-sign-state").textContent = "Apply the fictional signature, then review the signed PDF.";
    lock();
  };
  find("partner-pdf-download").onclick = () => { if (!pdfUrl) pdfLink(); };
  find("partner-pdf-close").onclick = () => pdfDialog.close();
  pdfDialog.addEventListener("cancel", event => { if (pending) event.preventDefault(); });
  pdfDialog.addEventListener("close", () => {
    if (pdfDialog.open) return;
    confirmStep(false);
    pdfFrame.removeAttribute("src");
    (form.hidden ? preview : find("partner-pdf-preview")).focus();
  });
  sign.onclick = () => {
    if (!pdfDialog.open || !reviewed || pending || id) return;
    signed = true;
    showPdf(pdfLink());
    find("partner-sign-state").textContent = "Your sample signature is in the PDF. Check it before sending.";
    lock();
    submit.focus();
  };
  submit.onclick = () => {
    if (!pdfDialog.open || !signed || pending || id) return;
    confirmStep(true);
  };
  find("partner-back-to-pdf").onclick = () => { confirmStep(false); submit.focus(); };
  function updateStatus(value, state) {
    status.textContent = value;
    updateBox.hidden = !value;
    updateBox.dataset.status = state || "";
  }
  const fieldNames = ["recipient", "cover", "work", "enrolment"];
  let scope = "default", manualResidence = "", id = "", key = "", pending = false, epoch = 0, timer = 0, receipt = null, prefilled = false;
  const shownReplies = new Set();
  const isNicolasScope = () => scope === "nicolas" || scope === "nicolas.rehearsal";
  const storageKey = () => baseKey + (scope === "default" ? "" : "." + scope);
  function restoreId() { try { id = sessionStorage.getItem(storageKey()) || ""; } catch {} }
  restoreId();
  function lock() {
    const frozen = pending || Boolean(id);
    for (const e of form.querySelectorAll("select,input")) e.disabled = frozen || (e.name === "recipient" && e.value === "canton" && manualResidence === "other");
    submit.disabled = frozen || !signed;
    confirmSend.disabled = frozen || !signed;
    find("partner-back-to-pdf").disabled = pending;
    find("partner-pdf-close").disabled = pending;
    find("enrolment-cancel").disabled = pending;
    enrolmentAttach.disabled = pending || !enrolmentChoice.checked;
    const rowUpload = find("partner-enrolment-row-action");
    if (rowUpload) rowUpload.disabled = pending;
    sign.disabled = frozen || !reviewed || signed;
    refresh.hidden = !id; refresh.disabled = pending;
    reset.hidden = !id; reset.disabled = pending;
    proof.hidden = receipt?.requestedEvidence !== "demo-enrolment"; proof.disabled = pending;
  }
  function previewForm(open) {
    form.hidden = !open;
    preview.setAttribute("aria-expanded", String(open));
    preview.hidden = !id;
    preview.textContent = open ? "Hide sent request" : "View the signed request";
  }
  function addLine(parent, title, detail) {
    const row = document.createElement("li"), name = document.createElement("strong");
    name.textContent = title; row.append(name, document.createTextNode(detail)); parent.append(row);
  }
  function evidence(title, state, detail) {
    const row = document.createElement("li"), label = document.createElement("strong"), statusTag = document.createElement("span"), sub = document.createElement("small");
    label.textContent = title; statusTag.textContent = state; statusTag.className = "partner-evidence-tag"; statusTag.dataset.evidence = state;
    sub.textContent = detail; row.append(label, statusTag, sub); docs.append(row); return row;
  }
  function renderDocuments() {
    docs.replaceChildren();
    const cover = form.elements.cover.value;
    const recipient = form.elements.recipient.value;
    const isCantonal = recipient === "canton";
    const institution = institutions[recipient] || institutions.canton;
    find("partner-title").textContent = institution.subject;
    find("partner-recipient-name").textContent = institution.name + " · " + institution.role;
    find("partner-monogram").textContent = institution.mark;
    const isTkExample = isNicolasScope() && cover === "foreign-statutory";
    const existing = { "foreign-statutory": isTkExample ? "Techniker Krankenkasse (TK)" : "Foreign statutory health cover", "foreign-private": "Foreign private health cover", swiss: "Swiss health cover", unknown: "Current health cover" };
    const proofAdded = receipt?.evidence === "demo-enrolment";
    const draftAttachment = form.elements.enrolment.value === "sample-attached";
    const proofAvailable = form.elements.enrolment.value === "available";
    evidence(existing[cover], cover === "unknown" ? "Not confirmed" : "Reported", isTkExample ? "Example German insurer for this fictional case. Swiss coverage isn’t verified." : cover === "unknown" ? "Check the policy before relying on it." : "Dates and coverage in Switzerland still need verification.");
    const enrolmentRow = evidence("Proof of enrolment", !isCantonal ? "Not requested" : proofAdded || draftAttachment ? "Sample attached" : proofAvailable ? "Available" : "Missing",
      !isCantonal ? "No proof is shared for a first insurer enquiry." : proofAdded || draftAttachment ? "Example University enrolment letter.pdf · fictional, not verified." : proofAvailable ? "Not attached to this request." : "Needed in the sample exemption case.");
    if (isCantonal && (!id || draftAttachment || proofAdded)) {
      const controls = document.createElement("div"), upload = document.createElement("button");
      controls.className = "partner-evidence-actions";
      upload.type = "button"; upload.className = "line"; upload.id = "partner-enrolment-row-action";
      upload.textContent = draftAttachment || proofAdded ? "View sample" : "Upload";
      upload.setAttribute("aria-label", draftAttachment || proofAdded ? "View sample proof of enrolment" : "Upload proof of enrolment");
      upload.onclick = () => openEnrolment(draftAttachment || proofAdded ? "view" : "draft", upload);
      controls.append(upload);
      if (draftAttachment && !id) {
        const remove = document.createElement("button"); remove.type = "button"; remove.className = "line";
        remove.textContent = "Remove"; remove.setAttribute("aria-label", "Remove sample proof of enrolment");
        remove.onclick = () => {
          form.elements.enrolment.value = "not-ready"; resetSignature();
          if (submitted) { key = ""; submitted = false; }
          pdfLink(); cacheDraft(); renderDocuments(); lock(); find("partner-enrolment-row-action").focus();
        };
        controls.append(remove);
      }
      enrolmentRow.append(controls);
    }
    evidence(isCantonal ? "Exemption decision" : "New policy", receipt?.decision ? "Demo decision ready" : "No decision", receipt?.decision ? "Sample outcome only. No real exemption was granted." : isCantonal ? "A receipt is not an exemption." : "No policy issued and no cover activated.");
  }
  function closeNotification(moveFocus = false) {
    if (notification.hidden) return;
    const focused = notification.contains(document.activeElement);
    notification.hidden = true;
    if (moveFocus && focused) (find("next-step-stage").hidden ? find("finish-review") : find("partner-update-title")).focus();
  }
  function notifyReply(next) {
    if (!["action_required", "under_review", "decision_available"].includes(next.status)) return;
    const marker = next.id + ":" + next.status;
    const storedKey = storageKey() + ".last-notified";
    if (shownReplies.has(marker)) return;
    shownReplies.add(marker);
    try {
      if (sessionStorage.getItem(storedKey) === marker) return;
      sessionStorage.setItem(storedKey, marker);
    } catch {}
    notificationTitle.textContent = next.status === "decision_available" ? "Your demo decision is available" : next.requestedEvidence === "demo-enrolment"
      ? "Enrolment proof needed"
      : next.status === "under_review" ? "Sample proof received" : institutions[next.recipient].name + " needs more details";
    notificationText.textContent = institutions[next.recipient].name + " (demo): " + next.reply;
    find("partner-notification-open").textContent = next.status === "decision_available" ? "Read decision" : next.requestedEvidence === "demo-enrolment" ? "Open proof request" : "Open request";
    notification.hidden = false;
  }
  find("partner-notification-dismiss").onclick = () => closeNotification(true);
  find("partner-notification-open").onclick = () => {
    closeNotification();
    if (find("next-step-stage").hidden) find("finish-review").click();
    if (receipt?.status === "decision_available") {
      find("partner-mailbox").open = true;
      const latest = find("partner-mail-list").querySelector("details");
      if (latest) { latest.open = true; latest.querySelector("summary").focus(); return; }
    }
    (receipt?.requestedEvidence === "demo-enrolment" && !proof.hidden && !proof.disabled ? proof : find("partner-update-title")).focus();
  };
  function renderInbox(next) {
    const list = find("partner-mail-list");
    list.replaceChildren();
    find("partner-mailbox-address").textContent = next?.mailbox || "";
    const messages = next?.mail || [];
    find("partner-mail-empty").hidden = messages.length > 0;
    for (const { subject, from, to, raw, extracted } of [...messages].reverse()) {
      const card = document.createElement("details"), title = document.createElement("summary");
      const metadata = document.createElement("small"), interpretation = document.createElement("p"), body = document.createElement("pre");
      title.textContent = subject;
      metadata.textContent = "From: " + from + " · To: " + to;
      interpretation.textContent = "Extracted status: " + (names[extracted?.status] || "Needs manual review");
      body.textContent = raw;
      card.append(title, metadata, interpretation, body); list.append(card);
    }
  }
  function scheduleRefresh(next) {
    clearTimeout(timer);
    if (next?.status === "received") timer = setTimeout(update, 4400);
    else if (next?.status === "under_review") timer = setTimeout(update, 1800);
  }
  function setReceipt(next) {
    if (next.mode !== "sandbox" || !names[next.status]) throw new Error("Unexpected partner response.");
    if (receipt?.id === next.id && receipt?.status === next.status && receipt?.updatedAt === next.updatedAt) { scheduleRefresh(next); return; }
    receipt = next; id = next.id;
    renderPresenter(next);
    find("partner-prefill-note").hidden = true;
    try { sessionStorage.setItem(storageKey(), id); } catch {}
    for (const k of fieldNames) if (next.submittedFields?.[k]) form.elements[k].value = next.submittedFields[k];
    signed = true;
    find("partner-sign-state").textContent = "Your signed request is on file.";
    if (!pdfUrl) pdfLink();
    renderInbox(next);
    updateStatus(names[next.status] + " · " + institutions[next.recipient].name + " · Reference " + id.slice(0, 8).toUpperCase() + ". " + next.reply, next.status);
    timeline.replaceChildren();
    for (const event of next.events || []) {
      const time = new Date(event.at);
      addLine(timeline, names[event.status] || "Update", Number.isNaN(+time) ? "" : time.toLocaleString([], { dateStyle: "short", timeStyle: "short" }));
    }
    timeline.hidden = !timeline.children.length;
    renderDocuments();
    previewForm(!form.hidden);
    scheduleRefresh(next);
    if (next.status !== "received") notifyReply(next);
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
      if (error.status !== 404) scheduleRefresh(receipt);
    } finally { if (token === epoch) { pending = false; lock(); } }
  }
  function eraseReceipt() {
    closeNotification(); renderPresenter(null); renderInbox(null); clearTimeout(timer); id = ""; key = ""; receipt = null; submitted = false; resetSignature();
    try { sessionStorage.removeItem(storageKey()); sessionStorage.removeItem(storageKey() + ".draft"); } catch {}
  }
  function clearView() {
    closeNotification(); renderPresenter(null); renderInbox(null); epoch++; pending = false; prefilled = false; clearTimeout(timer);
    receipt = null; id = ""; key = ""; submitted = false;
    packetDate = new Date(); resetSignature(); form.reset(); timeline.replaceChildren(); timeline.hidden = true; updateStatus("");
    manualResidence = ""; panel.hidden = true; find("partner-prefill-note").hidden = true; previewForm(false); lock();
  }
  preview.onclick = () => previewForm(form.hidden);
  form.addEventListener("input", event => {
    if (!pending && !id) {
      if (event.target.tagName === "SELECT" || event.target.type === "radio") {
        resetSignature();
        if (submitted) { key = ""; submitted = false; }
        pdfLink();
        cacheDraft();
      }
      renderDocuments(); lock();
    }
  });
  form.addEventListener("submit", event => event.preventDefault());
  confirmSend.onclick = async () => {
    if (!pdfDialog.open || confirmBox.hidden || !signed || pending || id) return;
    const token = epoch;
    key ||= crypto.randomUUID();
    const body = readFields();
    pending = true; submitted = true; lock();
    updateStatus("Sending your request…");
    try {
      const next = await call("/api/partner-sandbox", post({ ...body, key, approved: true, signature: "sample", profile: isNicolasScope() ? "nicolas" : "student" }));
      if (token === epoch) { previewForm(false); setReceipt(next); pdfDialog.close(); find("partner-update-title").focus(); }
    } catch (error) {
      if (token === epoch) {
        status.textContent = error.status === 404 ? "The local server is running an older version. Restart npm start, then retry." : error.status ? error.message : "Could not reach the local demo partner. Retry without creating a duplicate request.";
        sendError.textContent = status.textContent;
        sendError.hidden = false;
      }
    } finally { if (token === epoch) { pending = false; lock(); } }
  };
  proof.onclick = () => openEnrolment("reply", proof);
  async function submitProof() {
    if (!id || pending || receipt?.requestedEvidence !== "demo-enrolment") return;
    const token = epoch; pending = true; lock();
    try {
      const next = await call("/api/partner-sandbox/" + encodeURIComponent(id) + "/evidence", post({ approved: true, evidence: "demo-enrolment" }));
      if (token === epoch) { setReceipt(next); enrolmentDialog.close(); }
    } catch (error) {
      if (token === epoch) {
        status.textContent = error.status ? error.message : "Could not send the sample marker. Try again.";
        enrolmentError.textContent = status.textContent; enrolmentError.hidden = false;
      }
    } finally { if (token === epoch) { pending = false; lock(); } }
  }
  refresh.onclick = update;
  reset.onclick = () => {
    if (pending) return;
    epoch++; eraseReceipt(); packetDate = new Date(); timeline.replaceChildren(); timeline.hidden = true;
    updateStatus("");
    form.elements.enrolment.value = "not-ready";
    if (manualResidence === "other") form.elements.recipient.value = "insurer";
    renderDocuments(); pdfLink(); previewForm(true); lock();
  };
  lock();
  return {
    selectCase(isNicolas) {
      const next = typeof isNicolas === "string" && (isNicolas.startsWith("planner.") || isNicolas === "nicolas.rehearsal") ? isNicolas : isNicolas ? "nicolas" : "default";
      if (scope === next) return;
      clearView(); scope = next; restoreId();
    },
    show(state, plannerFields) {
      panel.hidden = false;
      manualResidence = plannerFields?.residence || "";
      find("partner-recommendation").hidden = !(scope === "nicolas" || (plannerFields?.residence === "zurich" && plannerFields?.cover === "foreign-statutory" && plannerFields?.work === "no"));
      find("partner-canton-note").hidden = manualResidence !== "other";
      if (!prefilled && !id) {
        previewForm(true);
        const sample = isNicolasScope() ? window.StudentCoverNicolas?.partnerDraft(state) : null;
        if (sample) {
          for (const field of fieldNames) form.elements[field].value = sample[field];
          find("partner-prefill-note").hidden = false;
          previewForm(true);
        } else if (plannerFields) {
          form.elements.cover.value = plannerFields.cover;
          form.elements.work.value = plannerFields.work;
          form.elements.recipient.value = manualResidence === "other" || plannerFields.cover === "unknown" ? "insurer" : "canton";
          find("partner-prefill-note").textContent = "Prefilled from your form. Only the fields below are included in the demo request.";
          find("partner-prefill-note").hidden = false;
        } else {
          const work = String(state?.work || "");
          if (/^No paid work reported$/i.test(work)) form.elements.work.value = "no";
          else if (/^Paid work in Italy only — confirmation needed$/i.test(work)) form.elements.work.value = "abroad";
          else if (/^Swiss employment(?: —| from )/i.test(work)) form.elements.work.value = "switzerland";
          else form.elements.work.value = "unknown";
          if (/^german statutory health insurance$/i.test(state?.existing || "")) form.elements.cover.value = "foreign-statutory";
        }
        try {
          const cached = JSON.parse(sessionStorage.getItem(storageKey() + ".draft"));
          for (const field of fieldNames) {
            if (!cached?.[field] || (field === "recipient" && cached[field] === "canton" && manualResidence === "other")) continue;
            const input = form.elements[field], choices = input.options || input;
            if (Array.from(choices).some(choice => choice.value === cached[field])) input.value = cached[field];
          }
        } catch {}
        prefilled = true;
      }
      if (!id && !pdfUrl) pdfLink();
      renderDocuments(); lock(); if (id) update();
    },
    clear() { eraseReceipt(); clearView(); }
  };
})();
