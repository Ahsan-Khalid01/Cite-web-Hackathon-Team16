// Shared by the SQLite server and D1 Worker. No verification codes are exported.
export async function feesPage(q, one, all, full = false) {
  const page = Math.max(1, Number.parseInt(q.get("p"), 10) || 1);
  const status = q.get("status") || "";
  const words = (q.get("search") || "")
    .trim()
    .slice(0, 150)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 10);
  const args = [status, status, ...words];
  const from =
    " FROM challans c JOIN users u ON u.id=c.student WHERE (?='' OR c.status=?)" +
    words
      .map(
        () =>
          " AND instr(lower(u.name||' '||u.rollNumber||' '||c.challanNumber),lower(?))>0",
      )
      .join("");
  const total = full ? 0 : (await one("SELECT count(*) n" + from, ...args)).n;
  const rows = await all(
    "SELECT c.id,c.challanNumber,c.amount,c.status,c.dueDate,c.paidAt,u.name,u.rollNumber" +
      from +
      " ORDER BY c.id DESC" +
      (full ? "" : " LIMIT 12 OFFSET ?"),
    ...args,
    ...(full ? [] : [(page - 1) * 12]),
  );
  return { rows, total: full ? rows.length : total, page };
}
export async function csvReport(q, one, all, check) {
  const kind = q.get("type");
  let rows, name;
  if (kind === "fees") {
    const result = await feesPage(q, one, all, true);
    name = "challans";
    rows = [
      [
        "Student",
        "Roll number",
        "Challan",
        "Amount PKR",
        "Status",
        "Due date",
        "Paid at UTC",
      ],
      ...result.rows.map((r) => [
        r.name,
        r.rollNumber,
        r.challanNumber,
        r.amount,
        r.status === "generated" ? "unpaid" : r.status,
        r.dueDate,
        r.paidAt ? new Date(r.paidAt).toISOString() : "",
      ]),
    ];
  } else {
    check(kind === "roster" || kind === "results", "Select a report.");
    const course = await one(
      "SELECT id,code,title FROM courses WHERE id=?",
      q.get("course"),
    );
    check(course, "Select a valid course.");
    name = kind + "-" + course.code.replace(/[^a-z0-9-]/gi, "");
    if (kind === "roster") {
      const data = await all(
        "SELECT u.name,u.rollNumber,r.status,r.createdAt FROM registrations r JOIN users u ON u.id=r.student WHERE r.course=? AND r.status!='dropped' ORDER BY r.createdAt,r.id",
        course.id,
      );
      rows = [
        ["Course", "Student", "Roll number", "Status", "Created UTC"],
        ...data.map((r) => [
          course.code,
          r.name,
          r.rollNumber,
          r.status,
          new Date(r.createdAt).toISOString(),
        ]),
      ];
    } else {
      const data = await all(
        "SELECT u.name,u.rollNumber,e.title,r.marks,e.totalMarks,r.grade FROM results r JOIN users u ON u.id=r.student JOIN exams e ON e.id=r.exam WHERE e.course=? ORDER BY e.id,u.name",
        course.id,
      );
      rows = [
        ["Course", "Student", "Roll number", "Exam", "Marks", "Total", "Grade"],
        ...data.map((r) => [
          course.code,
          r.name,
          r.rollNumber,
          r.title,
          r.marks,
          r.totalMarks,
          r.grade,
        ]),
      ];
    }
  }
  const quote = (v) =>
    '"' +
    (/^[=+@\s-]/.test(v) ? "'" : "") +
    String(v).replaceAll('"', '""') +
    '"';
  return {
    body:
      "\uFEFF" +
      rows.map((row) => row.map(quote).join(",")).join("\r\n") +
      "\r\n",
    name: name + ".csv",
    rows,
  };
}
