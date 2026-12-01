const campusPicker = document.querySelector("#campus");
campusPicker.value = new URLSearchParams(location.search).get("campus") === "eth" ? "eth" : "uzh";
function showCampus() {
  const isUZH = campusPicker.value === "uzh";
  const name = isUZH ? "University of Zurich" : "ETH Zurich";
  document.querySelector("#institution").textContent = name;
  document.querySelector("#institution").hidden = !isUZH;
  document.querySelector("#eth-logo").hidden = isUZH;
  document.querySelector("#programme").textContent = isUZH ? "Exchange" : "Master";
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
