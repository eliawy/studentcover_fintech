((root) => {
  const institutions = Object.freeze({
    canton: { name: "SVA Zürich", role: "Cantonal authority", mark: "SVA", subject: "Health insurance exemption enquiry" },
    insurer: { name: "CSS", role: "Swiss health insurer", mark: "CSS", subject: "Basic health insurance enquiry" },
    helsana: { name: "Helsana", role: "Swiss health insurer", mark: "H", subject: "Basic health insurance enquiry" }
  });
  const labels = {
    cover: { "foreign-statutory": "Foreign statutory cover", "foreign-private": "Foreign private cover", swiss: "Swiss health cover", unknown: "Not confirmed" },
    work: { no: "No paid work reported", abroad: "Abroad only", switzerland: "Switzerland", mixed: "Multiple countries", unknown: "Not confirmed" },
    enrolment: { available: "Available (not attached)", "not-ready": "Not ready", "sample-attached": "Fictional certificate attached" }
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
  function packet(fields, key, nicolas, signed, caseMailbox, date = new Date()) {
    const institution = institutions[fields.recipient] || institutions.canton;
    const canton = fields.recipient === "canton";
    const replyAddress = caseMailbox || mailbox(key, nicolas);
    const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Europe/Zurich" }).format(date);
    const evidence = canton ? [
      ["Enrolment certificate", fields.enrolment === "sample-attached" ? "Sample certificate attached; not verified" : fields.enrolment === "available" ? "Available, not attached" : "Missing, not attached"],
      ...(fields.cover === "foreign-statutory"
        ? [["EHIC front and back", "Not attached; dates unverified"]]
        : fields.cover === "foreign-private"
          ? [["Policy and equivalence evidence", "Not attached; equivalence unverified"]]
          : [["Existing insurance evidence", "Not confirmed, not attached"]]),
      ["Other documents", "Confirm with the canton before filing"]
    ] : [
      ["Requested start date", "To confirm before an application"],
      ["Insurance model and deductible", "Not chosen; request available options"],
      ["Existing policy documents", "Not shared for an initial enquiry"]
    ];
    return {
      institution, mailbox: replyAddress, subject: institution.subject, canton, date: dateLabel,
      caseReference: /^([a-z]+)\.case-([a-f0-9]{8})@studentcover\.invalid$/.exec(replyAddress)?.[2]?.toUpperCase() || "DRAFT",
      person: nicolas ? "Nicolas (fictional demo profile)" : "Student (fictional demo profile)",
      signature: signed ? nicolas ? "Nicolas (demo signature)" : "Student (demo signature)" : "Signature pending",
      signatureDate: signed ? dateLabel : "Not signed",
      facts: [
        ["Semester", nicolas ? "Sep 2028 - Feb 2029 (sample)" : "Not shared in this demo"],
        ["Place of residence", nicolas ? "Zurich (sample)" : "Not shared in this demo"],
        ["Existing cover", (labels.cover[fields.cover] || labels.cover.unknown) + (fields.cover && fields.cover !== "unknown" ? " (declared)" : "")],
        ["Paid work", (labels.work[fields.work] || labels.work.unknown) + (fields.work && fields.work !== "unknown" ? " (declared)" : "")]
      ],
      evidence,
      request: canton
        ? ["Please confirm what proof you need to assess an exemption for this stay.", "Existing cover and any applicable dates still require verification."]
        : ["Please tell the student how to apply for Swiss basic health insurance.", "Provide the next steps and available options. This is an initial enquiry."],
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
    function box(x,y,w,h,fill) { content += `${fill} rg ${x} ${y} ${w} ${h} re f\n`; }
    function section(str,y) { line(str, 50, y, 9, "F2", blue); }
    function rows(items,y) {
      items.forEach(([label,value],i) => {
        const row = y - 20 * i;
        line(label, 51, row, 10, "F2");
        line(value, 228, row, 10);
        rule(row - 6);
      });
    }
    box(0,826,595,16, blue);
    line("STUDENTCOVER", 50, 792, 12, "F2", blue);
    line("DEMO REQUEST PACK", 395, 792, 10, "F2", blue);
    line(data.subject, 50, 752, 22, "F2");
    line("Case " + data.caseReference + "   |   " + data.date, 50, 728, 10);
    rule(709);
    section("PREPARED FOR", 688);
    line(data.institution.name + " | " + data.institution.role, 50, 670, 10);
    line("Prepared by: " + data.person, 50, 653, 10);
    line("Reply to: " + data.mailbox, 50, 636, 10);
    box(43,566,509,52,"0.94 0.96 1");
    data.request.forEach((p, i) => line(p, 51, 598 - 17 * i, 11));
    section("REPORTED CASE INFORMATION", 543);
    rows(data.facts,522);
    section(data.canton ? "EVIDENCE CHECKLIST" : "DETAILS TO REVIEW BEFORE APPLYING", 431);
    rows(data.evidence,410);
    line(data.distinction, 50, 339, 10, "F2");
    line("Reply with any missing information and the case reference above.", 50, 322, 10);
    box(43,206,509,85, "0.94 0.96 1");
    section("STUDENT SIGNATURE", 272);
    line(data.signature, 50, 246, 18, "F3");
    line(data.signatureDate, 50, 225, 10);
    rule(177);
    line("Classroom demonstration only. No message leaves StudentCover.", 50, 157, 9, "F2", blue);
    line("Not an official form or a legally binding signature, policy or authority decision.", 50, 140, 9);
    return assemble(content);
  }
  const enrolmentSample = Object.freeze({
    id: "demo-enrolment",
    name: "Example University enrolment letter.pdf",
    description: "Built-in fictional certificate for the sample Zurich exchange. It cannot be used as real enrolment proof."
  });
  function enrolmentPdf(nicolas = false) {
    const facts = [
      [50,785,12,"F2","STUDENTCOVER | SAMPLE DOCUMENT"],
      [50,739,23,"F2","Proof of enrolment"],
      [50,710,13,"F2","Example University (fictional issuer)"],
      [50,655,11,"F1","Student: " + (nicolas ? "Nicolas (fictional demo profile)" : "Sample exchange student")],
      [50,628,11,"F1","Programme: Zurich semester exchange"],
      [50,601,11,"F1","Sample period: September 2028 - February 2029"],
      [50,548,11,"F1","This sample illustrates a typical evidence document in a demo."],
      [50,527,11,"F1","It was not issued by a university and does not verify enrolment."],
      [50,461,11,"F2","NOT VALID FOR SUBMISSION OUTSIDE STUDENTCOVER"]
    ];
    const esc = s => s.replace(/[\\()]/g, "\\$&");
    const content = "0.13 0.29 0.63 rg 0 826 595 16 re f\n" + facts.map(([x,y,size,font,value]) =>
      `BT /${font} ${size} Tf 0.08 0.16 0.30 rg ${x} ${y} Td (${esc(value)}) Tj ET\n`).join("");
    return assemble(content);
  }
  function assemble(content) {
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
  const api = { institutions, validatePlannerFields, fromPlanner, mailbox, packet, pdf, enrolmentSample, enrolmentPdf };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StudentCoverPacket = api;
})(typeof window === "object" ? window : globalThis);
