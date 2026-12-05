((root) => {
  const institutions = Object.freeze({
    canton: { name: "SVA Zürich", role: "Cantonal authority", mark: "SVA", subject: "Health insurance exemption enquiry" },
    insurer: { name: "CSS", role: "Swiss health insurer", mark: "CSS", subject: "Basic health insurance enquiry" },
    helsana: { name: "Helsana", role: "Swiss health insurer", mark: "H", subject: "Basic health insurance enquiry" }
  });
  const labels = {
    cover: { "foreign-statutory": "Foreign statutory cover", "foreign-private": "Foreign private cover", swiss: "Swiss health cover", unknown: "Not confirmed" },
    work: { no: "No paid work reported", abroad: "Abroad only", switzerland: "Switzerland", mixed: "Multiple countries", unknown: "Not confirmed" },
    enrolment: { available: "Available (not attached)", "not-ready": "Not ready" }
  };
  function validatePlannerFields(values) {
    return {
      cover: Object.hasOwn(labels.cover, values?.cover) ? values.cover : "unknown",
      work: Object.hasOwn(labels.work, values?.work) ? values.work : "unknown",
      residence: ["zurich", "other"].includes(values?.residence) ? values.residence : "unknown"
    };
  }
  function fromPlanner(profile={}) {
    const cover = {
      "EU/EFTA/UK state insurance (EHIC or GHIC)": "foreign-statutory",
      "Private insurance from an EU or non-EU country": "foreign-private"
    };
    const work = {
      "No paid work": "no",
      "Working in Switzerland": profile.remoteWork === "Yes" ? "mixed" : profile.remoteWork === "No" ? "switzerland" : "unknown",
      "Working abroad only": "abroad",
      "Working in Switzerland and abroad": "mixed"
    };
    return validatePlannerFields({
      cover: cover[profile.policy], work: work[profile.work],
      residence: profile.home === "Zurich" ? "zurich" : profile.home === "Another canton" ? "other" : "unknown"
    });
  }
  function mailbox(key, nicolas = false) {
    return (nicolas ? "nicolas" : "student") + ".case-" + (/^[0-9a-f-]{36}$/i.test(key || "") ? key.split("-")[0] : "draft") + "@studentcover.invalid";
  }
  function packet(fields, key, nicolas, signed, caseMailbox) {
    const institution = institutions[fields.recipient] || institutions.canton;
    const canton = fields.recipient === "canton";
    return {
      institution,
      mailbox: caseMailbox || mailbox(key, nicolas),
      subject: institution.subject,
      person: nicolas ? "Nicolas (fictional demo profile)" : "Student (fictional demo profile)",
      signature: signed ? nicolas ? "Nicolas (demo signature)" : "Student (demo signature)" : "Signature pending",
      rows: [
        ["Existing cover", labels.cover[fields.cover] || labels.cover.unknown],
        ["Reported work", labels.work[fields.work] || labels.work.unknown],
        ["Proof of enrolment", labels.enrolment[fields.enrolment] || labels.enrolment["not-ready"]]
      ],
      request: canton
        ? ["Please advise which documents are needed to assess whether", "the student may keep their existing health cover."]
        : ["Please confirm what details are needed to request a quote", "for Swiss basic health insurance."],
      distinction: canton ? "This enquiry does not grant an exemption." : "This enquiry does not request or activate a policy."
    };
  }
  function pdf(data) {
    const esc = s => String(s).replace(/ü/g, "ue").normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/[\\()]/g, "\\$&");
    const ink = "0.08 0.16 0.30", blue = "0.13 0.29 0.63";
    let content = "";
    function line(str, x, y, size = 11, font = "F1", color = ink) {
      content += `BT /${font} ${size} Tf ${color} rg ${x} ${y} Td (${esc(str)}) Tj ET\n`;
    }
    function rule(y) { content += `0.82 0.87 0.94 RG 50 ${y} m 545 ${y} l S\n`; }
    line("STUDENTCOVER", 50, 786, 12, "F2", blue);
    line("FICTIONAL DEMO REQUEST", 50, 755, 9, "F2", blue);
    line(data.subject, 50, 719, 23, "F2");
    line("To: " + data.institution.name + " | " + data.institution.role, 50, 686, 11);
    line("From: " + data.person, 50, 667);
    line("Reply mailbox: " + data.mailbox, 50, 648);
    rule(628);
    data.request.forEach((p, i) => line(p, 50, 603 - 18 * i));
    data.rows.forEach(([label,value],i) => {
      const y = 533 - 38 * i;
      line(label, 50, y, 11, "F2");
      line(value, 201, y);
      rule(y - 10);
    });
    line("Signature", 50, 365, 10, "F2", blue);
    line(data.signature, 50, 341, 17, "F3");
    rule(328);
    line(data.distinction, 50, 285, 11, "F2");
    line("Demonstration only. No external email or application is sent.", 50, 267);
    const objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic >>",
      `<< /Length ${content.length} >>\nstream\n${content}endstream`
    ];
    let result = "%PDF-1.4\n";
    const offsets = [0];
    objects.forEach((object,i) => { offsets.push(result.length); result += `${i + 1} 0 obj\n${object}\nendobj\n`; });
    const xref = result.length;
    result += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
    offsets.slice(1).forEach(offset => { result += String(offset).padStart(10, "0") + " 00000 n \n"; });
    return result + `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  }
  const api = { institutions, validatePlannerFields, fromPlanner, mailbox, packet, pdf };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StudentCoverPacket = api;
})(typeof window === "object" ? window : globalThis);
