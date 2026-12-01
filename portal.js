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
  document.querySelector(".active small").textContent = pilotNote;
  document.querySelector("#launch").href = "studentcover.html?from=" + campusPicker.value;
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

document.querySelector("#issue-cert").addEventListener("click", async () => {
  const status = document.querySelector("#cert-status");
  const isUZH = campusPicker.value === "uzh";
  try {
    walletToken = await SC.issue({
      givenName: "Maria", familyName: "Rossi", dateOfBirth: "2004-05-16",
      institution: isUZH ? "University of Zurich" : "ETH Zurich",
      programme: isUZH ? "Exchange" : "Master",
      enrolmentStatus: "Enrolled",
      studyEnd: isUZH ? "2029-02-28" : "2030-07-31"
    });
    document.querySelector("#launch").href = "studentcover.html?from=" + campusPicker.value + "#wallet=" + encodeURIComponent(walletToken);
    document.querySelector(".active small").textContent = "Pilot welcome link · Your certificate comes along inside the link. It is not sent to any server in this demo.";
    status.textContent = "Certificate issued to your wallet. It is valid for 30 days, and “Plan my semester” brings it along.";
  } catch (err) {
    status.textContent = "This browser blocks the cryptography the demo needs. Open the page over https or from localhost.";
  }
});
