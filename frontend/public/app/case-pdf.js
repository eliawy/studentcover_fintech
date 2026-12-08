// Builds the application PDF from the reviewed case. Helvetica, WinAnsi encoding, one A4 page.
window.SCPdf = (() => {
  const W = 595, H = 842;
  function esc(s) { return String(s).replace(/[\\()]/g, "\\$&").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u00b7/g, "\u00b7"); }
  function app({ form, docs, strokes, date, reference }) {
    let c = "";
    const text = (s, x, y, size = 10, bold = false, rgb = "0.09 0.15 0.27") => { c += `BT /${bold ? "F2" : "F1"} ${size} Tf ${rgb} rg ${x} ${y} Td (${esc(s)}) Tj ET\n`; };
    const rect = (x, y, w, h, rgb) => { c += `${rgb} rg ${x} ${y} ${w} ${h} re f\n`; };
    const line = (x1, y1, x2, y2, rgb = "0.85 0.87 0.91") => { c += `${rgb} RG 0.8 w ${x1} ${y1} m ${x2} ${y2} l S\n`; };
    const blue = "0.13 0.31 0.72", muted = "0.36 0.42 0.52";
    rect(0, H - 6, W, 6, blue);
    // brand mark
    rect(48, 784, 22, 22, blue);
    c += `1 1 1 RG 1.6 w 1 J 53 796 m 53 799 55 801 58 801 c 62 801 64 799 64 796 c 64 793 62 791 59 791 c S\n`;
    text("StudentCover", 78, 790, 12, true, blue);
    text("Prepared " + date + "  ·  Ref. " + reference, 360, 790, 8.5, false, muted);
    text("Application for exemption from", 48, 742, 20, true);
    text("compulsory health insurance", 48, 718, 20, true);
    text("To: SVA Zürich, Compulsory health insurance (KVG)", 48, 692, 10, false, muted);
    let y = 660;
    for (const group of form) {
      text(group.title.toUpperCase(), 48, y, 8, true, blue); y -= 16;
      for (const [k, v] of group.rows) { text(k, 48, y, 9.5, false, muted); text(v, 210, y, 9.5); line(48, y - 6, 547, y - 6); y -= 19; }
      y -= 10;
    }
    text("ENCLOSURES", 48, y, 8, true, blue); y -= 16;
    for (const d of docs) { text("\u2022  " + d, 56, y, 9.5); y -= 15; }
    y -= 12;
    text("DECLARATION", 48, y, 8, true, blue); y -= 15;
    text("I confirm that the information above is correct and complete. I will inform SVA Zürich", 48, y, 9.5); y -= 13;
    text("immediately about any change, in particular about paid work in Switzerland.", 48, y, 9.5); y -= 22;
    // signature box
    const boxTop = y, boxH = 74;
    rect(48, boxTop - boxH, 499, boxH, "0.96 0.97 0.99");
    text("Zürich, " + date, 60, boxTop - boxH + 12, 9, false, muted);
    text("Nicolas Engel", 380, boxTop - boxH + 12, 9, false, muted);
    if (strokes && strokes.length) {
      const pts = strokes.flat(); const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const s = Math.min(150 / Math.max(1, maxX - minX), 42 / Math.max(1, maxY - minY));
      const ox = 380, oy = boxTop - 18;
      c += `0.10 0.20 0.48 RG 1.3 w 1 J 1 j\n`;
      for (const st of strokes) {
        if (st.length < 2) continue;
        st.forEach((p, i) => { c += `${(ox + (p[0] - minX) * s).toFixed(1)} ${(oy - (p[1] - minY) * s).toFixed(1)} ${i ? "l" : "m"}\n`; });
        c += "S\n";
      }
    } else {
      text("Not yet signed", 380, boxTop - 34, 10, false, "0.7 0.4 0.1");
    }
    line(48, 60, 547, 60);
    text("Prepared with StudentCover from information confirmed by the applicant. SVA Zürich decides on the exemption.", 48, 46, 7.5, false, muted);
    return build(c);
  }
  // Pre-flight sheet: the answers for SVA's online form in its own step order. A preparation aid, not an application.
  function sheet({ sva, docs, date }) {
    let c = "";
    const text = (s, x, y, size = 10, bold = false, rgb = "0.09 0.15 0.27") => { c += `BT /${bold ? "F2" : "F1"} ${size} Tf ${rgb} rg ${x} ${y} Td (${esc(s)}) Tj ET\n`; };
    const rect = (x, y, w, h, rgb) => { c += `${rgb} rg ${x} ${y} ${w} ${h} re f\n`; };
    const line = (x1, y1, x2, y2, rgb = "0.85 0.87 0.91") => { c += `${rgb} RG 0.8 w ${x1} ${y1} m ${x2} ${y2} l S\n`; };
    const blue = "0.13 0.31 0.72", muted = "0.36 0.42 0.52";
    rect(0, H - 6, W, 6, blue);
    text("StudentCover", 48, 796, 12, true, blue);
    text("Prepared " + date, 450, 796, 8.5, false, muted);
    text("Pre-flight sheet for SVA Z\u00fcrich's online form", 48, 756, 18, true);
    text("Exemption from compulsory health insurance. This is a preparation aid, not an application.", 48, 736, 9.5, false, muted);
    text("SVA's form cannot be saved: open it with this sheet next to it, fill it in and submit it yourself in one go.", 48, 722, 9.5, false, muted);
    text("Form: eadminportal.ch/svazh/ekvg  (5 steps, uploads in step 4, submit at the end of step 4)", 48, 708, 9.5, false, muted);
    let y = 680;
    for (const step of sva.steps) {
      text(("Step " + step.n + "  " + step.title).toUpperCase(), 48, y, 8, true, blue); y -= 16;
      for (const [k, v] of step.rows || []) { text(k, 48, y, 9.5, false, muted); text(v.replace(/[\u201c\u201d]/g, '"'), 205, y, 9.5); line(48, y - 6, 547, y - 6); y -= 18; }
      for (const u of step.uploads || []) { text("\u2022  " + u.label + (u.required ? "" : "  (only if available)"), 56, y, 9.5); y -= 15; }
      y -= 8;
    }
    text("FILES READY", 48, y, 8, true, blue); y -= 15;
    for (const d of docs) { text("\u2022  " + d, 56, y, 9.5); y -= 15; }
    text("Formats JPG, PNG or PDF, " + sva.limitMb + " MB in total.", 56, y, 9, false, muted);
    line(48, 60, 547, 60);
    text("StudentCover never submits for you. SVA Z\u00fcrich decides on the exemption.", 48, 46, 7.5, false, muted);
    return build(c);
  }
  function build(content) {
    const objs = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
      `<< /Length ${content.length} >>\nstream\n${content}endstream`
    ];
    let out = "%PDF-1.4\n"; const off = [];
    objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const x = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("");
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) { const code = out.charCodeAt(i); bytes[i] = code === 0x2022 ? 0x95 : code === 0xb7 ? 0xb7 : code < 256 ? code : 0x3f; }
    return new Blob([bytes], { type: "application/pdf" });
  }
  return { app, sheet };
})();
