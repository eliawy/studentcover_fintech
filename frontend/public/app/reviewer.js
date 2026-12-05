(() => {
  const byId = id => document.getElementById(id);
  const status = byId("reviewer-status"), release = byId("reviewer-release"), box = byId("reviewer-confirm");
  const send = byId("reviewer-send"), cancel = byId("reviewer-cancel");
  const key = location.hash.slice(1);
  if (!/^[0-9a-f-]{36}$/.test(key)) { status.textContent = "Open the exact reviewer link from the student case’s Presenter tools."; return; }
  const endpoint = "/api/partner-sandbox/reviewer/" + encodeURIComponent(key);
  let ready = false, busy = false;
  async function request(options) {
    const response = await fetch(endpoint, {cache:"no-store", ...options});
    const result = await response.json();
    if (!response.ok) throw Error(result.error || "Could not open the local case.");
    return result;
  }
  function show(data) {
    ready = data.status === "under_review";
    release.disabled = !ready || busy;
    const ref = "Case " + data.reference + " · " + data.recipientName + " · ";
    status.textContent = ref + (data.decisionAvailable ? "Demo decision released. You can return to the student window." : ready ? "Under review. Ready for the presenter to release a demo decision." : "Waiting for the student case to enter review.");
    if (!ready) box.hidden = true;
  }
  release.onclick = () => { if (ready && !busy) { box.hidden = false; release.hidden = true; byId("reviewer-confirm-title").focus(); } };
  cancel.onclick = () => { if (!busy) { box.hidden = true; release.hidden = false; release.focus(); } };
  send.onclick = async () => {
    if (!ready || busy || box.hidden) return;
    busy = true; send.disabled = cancel.disabled = true;
    try {
      show(await request({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({approved:true,decision:"sample-exemption-approved"})}));
      release.hidden = true;
    } catch (error) { status.textContent = error.message; }
    finally { busy = false; send.disabled = cancel.disabled = false; }
  };
  request().then(show, error => { status.textContent = error.message; });
})();
