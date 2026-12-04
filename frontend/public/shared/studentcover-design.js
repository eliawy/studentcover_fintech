(() => {
  let design = "waypoint";
  try {
    const requested = new URL(location.href).searchParams.get("design");
    if (["fieldnotes", "waypoint", "folio"].includes(requested)) {
      design = requested === "fieldnotes" ? "fieldnotes" : "waypoint";
      localStorage.setItem("studentcover.design.v2", design);
    } else {
      const saved = localStorage.getItem("studentcover.design.v2");
      if (["fieldnotes", "waypoint"].includes(saved)) design = saved;
    }
  } catch {}
  document.documentElement.dataset.design = design;
})();
