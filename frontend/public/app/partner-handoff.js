window.StudentCoverPartner = (() => {
  const form = document.getElementById("partner-form");
  const panel = document.getElementById("partner-handoff");
  if (!form || !panel) return { show() {}, clear() {} };
  const status = document.getElementById("partner-status");
  const consent = form.elements.approved;
  const submit = document.getElementById("partner-submit");
  const refresh = document.getElementById("partner-refresh");
  const keyName = "studentcover.partnerSandbox.v1";
  let id = "", key = "", pending = false, epoch = 0, timer = 0;
  let prefilled = false;
  try { id = sessionStorage.getItem(keyName) || ""; } catch {}
  function lock(freeze = pending || Boolean(id)) {
    for (const el of form.querySelectorAll("select,input")) el.disabled = freeze;
    submit.disabled = freeze || !consent.checked;
    refresh.hidden = !id;
    refresh.disabled = pending;
  }
  function setReceipt(receipt) {
    if (receipt.mode !== "sandbox") throw new Error("Unexpected partner response.");
    id = receipt.id;
    try { sessionStorage.setItem(keyName, id); } catch {}
    const label = receipt.status === "received" ? "Received" : "Action required";
    status.textContent = label + " · " + receipt.recipientName + " · Reference " + id.slice(0, 8).toUpperCase() + ". " + receipt.reply;
    clearTimeout(timer);
    if (receipt.status === "received") timer = setTimeout(update, 4300);
  }
  async function call(url, options) {
    const response = await fetch(url, { cache: "no-store", ...options });
    const body = await response.json();
    if (!response.ok) throw Object.assign(new Error(body.error || "Demo partner unavailable."), { status: response.status });
    return body;
  }
  async function update() {
    if (!id || pending || panel.hidden) return;
    const token = epoch;
    pending = true; lock();
    try {
      const receipt = await call("/api/partner-sandbox/" + encodeURIComponent(id));
      if (token === epoch) setReceipt(receipt);
    } catch (error) {
      if (token !== epoch) return;
      if (error.status === 404) {
        memoClear();
      }
      status.textContent = error.status ? error.message : "Could not reach the local demo partner. Try refreshing.";
    } finally { if (token === epoch) { pending = false; lock(); } }
  }
  function memoClear() {
    clearTimeout(timer); id = ""; key = ""; consent.checked = false;
    try { sessionStorage.removeItem(keyName); } catch {}
  }
  form.addEventListener("input", () => { key = ""; if (!pending && !id) {
    if (document.activeElement && document.activeElement.tagName === "SELECT") consent.checked = false;
    lock();
  } });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!consent.checked || pending || id) return;
    const token = epoch;
    key ||= crypto.randomUUID();
    const body = Object.fromEntries(["recipient", "cover", "work", "enrolment"].map(k => [k, form.elements[k].value]));
    pending = true; lock();
    status.textContent = "Sending the reviewed sample fields to the local demo partner…";
    try {
      const receipt = await call("/api/partner-sandbox", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, key, approved: true }) });
      if (token === epoch) setReceipt(receipt);
    } catch (error) {
      if (token === epoch) status.textContent = error.status ? error.message : "Could not reach the local demo partner. Retry to check without submitting twice.";
    } finally { if (token === epoch) { pending = false; lock(); } }
  });
  refresh.onclick = update;
  document.getElementById("partner-reset").onclick = () => {
    epoch++; pending = false; memoClear();
    status.textContent = "Ready to review a new sample request.";
    lock();
  };
  lock();
  return {
    show(state) {
      panel.hidden = false;
      if (!prefilled && !id) {
        const work = String(state?.work || "");
        if (/^No paid work reported$/i.test(work)) form.elements.work.value = "no";
        else if (/^Paid work in Italy only — confirmation needed$/i.test(work)) form.elements.work.value = "abroad";
        else if (/^Swiss employment(?: —| from )/i.test(work)) form.elements.work.value = "switzerland";
        else form.elements.work.value = "unknown";
        const cover = String(state?.existing || "");
        if (/^german statutory health insurance$/i.test(cover)) form.elements.cover.value = "foreign-statutory";
        prefilled = true;
      }
      lock(); if (id) update();
    },
    clear() {
      epoch++; pending = false; prefilled = false; memoClear(); form.reset();
      status.textContent = ""; panel.hidden = true; lock();
    }
  };
})();
