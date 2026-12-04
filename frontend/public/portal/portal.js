const certButton = document.querySelector("#issue-cert");
const certRow = certButton.closest(".row");
let walletToken = "";
const pilotNote = document.querySelector(".active small").textContent;
const campusPicker = document.querySelector("#campus");
campusPicker.value = new URLSearchParams(location.search).get("campus") === "eth" ? "eth" : "uzh";
function showCampus() {
  const isUZH = campusPicker.value === "uzh";
  const name = isUZH ? "University of Zurich" : "ETH Zurich";
  document.querySelector("#institution").textContent = name;
  document.querySelector("#institution").hidden = !isUZH;
  document.querySelector("#eth-logo").hidden = isUZH;
  document.querySelector("#programme").textContent = isUZH ? "Exchange" : "Master";
  walletToken = "";
  document.querySelector("#cert-status").textContent = "";
  { certButton.disabled = false; certButton.textContent = "Get my certificate"; const m = certRow.querySelector(".circle, .check"); m.className = "circle sc-step-glyph"; m.innerHTML = StudentCoverIcons.mark("review"); }
  document.querySelector(".active small").textContent = pilotNote;
  document.querySelector("#launch").href = "../app/index.html?from=" + campusPicker.value;
  document.title = name + " · Pre-arrival checklist (demo)";
  document.body.classList.toggle("uzh", isUZH);
  document.querySelector("#task1").textContent = isUZH ? "Submit application and pay the fee" : "Accept admission offer";
  document.querySelector("#task2").textContent = isUZH ? "Receive your admission letter" : "Submit enrolment details";
  document.querySelector("#footnote").textContent = isUZH
    ? "Fictional demo portal inspired by the public UZH application process. Not affiliated with the University of Zurich."
    : "Fictional university portal for the StudentCover classroom demo.";
}
campusPicker.addEventListener("change", showCampus);
showCampus();

certButton.addEventListener("click", async () => {
  const status = document.querySelector("#cert-status");
  const isUZH = campusPicker.value === "uzh";
  try {
    walletToken = await SCAPI.issue({
      givenName: "Maria", familyName: "Rossi", dateOfBirth: "2004-05-16",
      matriculationNumber: "99-123-456", nationality: "Italian", homeAddress: "Via Roma 12, 20121 Milano",
      institution: isUZH ? "University of Zurich" : "ETH Zurich",
      programme: isUZH ? "Exchange" : "Master",
      enrolmentStatus: "Enrolled",
      studyEnd: isUZH ? "2029-02-28" : "2030-07-31"
    });
    document.querySelector("#launch").href = "../app/index.html?from=" + campusPicker.value + "#wallet=" + encodeURIComponent(walletToken);
    document.querySelector(".active small").textContent = "Pilot welcome link · Your certificate comes along inside the link. It is not sent to any server in this demo.";
    const mark = certRow.querySelector(".circle, .check");
    mark.className = "check sc-step-glyph"; mark.innerHTML = StudentCoverIcons.mark("check");
    certButton.textContent = "Certificate issued"; certButton.disabled = true;
    status.textContent = "Certificate issued to you. It is valid for 30 days, and “Plan my semester” brings it along.";
  } catch (err) {
    status.textContent = SCAPI.mode === "server"
      ? "The StudentCover server could not issue the certificate (" + err.message + "). Check that the backend is running."
      : "This browser blocks the cryptography the demo needs. Open the page over https or from localhost.";
  }
});
