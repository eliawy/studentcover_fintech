(() => {
  const paths={
    home:'<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
    profile:'<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="10" r="2"/><path d="M5.5 15.5c1.6-2 4.3-2 6 0M14 10h4M14 14h4"/>',
    shield:'<path d="M12 3 4 6v5c0 5 3 8 8 10 5-2 8-5 8-10V6z"/><path d="m8.5 12 2.3 2.4 4.7-5"/>',
    review:'<path d="M6 3h8l4 4v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM14 3v5h4"/><path d="m8 14 2 2 4-4"/>',
    inbox:'<path d="M4 4h16l2 10v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-4z"/><path d="M2 14h6l2 3h4l2-3h6"/>',
    form:'<path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5M8 8h5M8 12h2"/><path d="m13 15 5.5-5.5 2 2L15 17l-3 1z"/>',
    voice:'<path d="M4 10v4m4-7v10m4-14v18m4-14v10m4-7v4"/>',
    chat:'<path d="M21 11.5a8 8 0 0 1-8 8H4l1.6-4A8 8 0 0 1 13 3.5a8 8 0 0 1 8 8z"/><path d="M8 11.5h.01m4.5 0h.01m4.5 0h.01"/>',
    campus:'<path d="m2 9 10-5 10 5-10 5zm4 2v6c3.2 2.8 8.8 2.8 12 0v-6m4-2v7"/>',
    reset:'<path d="M4 12a8 8 0 1 1 2.3 5.7M4 12V6m0 6h6"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    flag:'<path d="M5 21V4m0 1c4-4 10 4 14 0v10c-4 4-10-4-14 0"/>',
    briefcase:'<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m-13 6h18m-9-1v3"/>',
    plane:'<path d="m22 2-9 20-3-8-8-3zM22 2 10 14"/>',
    bell:'<path d="M5 17h14l-2-4V9a5 5 0 1 0-10 0v4zm5 3a2 2 0 0 0 4 0"/>',
    back:'<path d="m10 6-6 6 6 6M4 12h16"/>',
    play:'<path d="m8 5 12 7-12 7z"/>',
    lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>'
  };
  function mark(name){
    const shape=Object.hasOwn(paths,name)?paths[name]:"";
    return shape?'<svg class="sc-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+shape+'</svg>':"";
  }
  window.StudentCoverIcons={mark};
  for(const slot of document.querySelectorAll("[data-sc-icon]"))slot.innerHTML=mark(slot.dataset.scIcon);
})();
