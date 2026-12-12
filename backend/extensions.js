// Shared by the Node submission and the hosted Worker. Writes are committed as one batch.
export async function extra(
  route,
  u,
  b,
  q,
  { one, all, run, hash, token, check },
) {
  const now = Date.now();
  const sha = async (text) =>
    Array.from(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
      ),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
  const note = (id, msg) =>
    run(
      "INSERT INTO notifications(student,message,createdAt) VALUES(?,?,?)",
      id,
      msg,
      now,
    );
  const event = (msg) =>
    run(
      "INSERT INTO events(actor,summary,stamp) VALUES(?,?,?)",
      u.id,
      msg,
      now,
    );
  if (route === "POST /api/admin/students") {
    const name = String(b.name || "").trim(),
      roll = String(b.roll || "")
        .trim()
        .toUpperCase(),
      amount = Number(b.amount);
    check(
      name.length >= 2 && name.length <= 60 && /^[A-Z0-9-]{4,25}$/.test(roll),
      "Check name and roll number.",
    );
    check(
      Number.isInteger(amount) &&
        amount > 0 &&
        amount <= 10000000 &&
        /^\d{4}-\d\d-\d\d$/.test(b.due) &&
        Number.isFinite(Date.parse(b.due)),
      "Check fee and due date.",
    );
    check(
      typeof b.password === "string" &&
        b.password.trim().length >= 8 &&
        b.password.length <= 100,
      "Use 8–100 password characters.",
    );
    check(
      !(await one("SELECT id FROM users WHERE rollNumber=?", roll)),
      "Roll number already used.",
    );
    const number = "CF-" + token().slice(0, 12);
    run(
      "INSERT INTO users(name,rollNumber,email,passwordHash,role,semester,department) VALUES(?,?,?,?,'student',?,?)",
      name,
      roll,
      roll.toLowerCase() + "@demo.test",
      await hash(b.password.trim()),
      u.semester,
      u.department,
    );
    run(
      "INSERT INTO challans(challanNumber,student,semester,amount,dueDate,status,verificationCode) SELECT ?,id,semester,?,?,'generated',? FROM users WHERE rollNumber=?",
      number,
      amount,
      b.due,
      token(),
      roll,
    );
    event("Created " + roll + " and challan " + number);
    return { number, roll };
  }
  if (route === "POST /api/admin/reissue") {
    const f = await one(
      "SELECT * FROM challans WHERE id=? AND status='rejected'",
      b.id,
    );
    check(f, "Only rejected challans can be reopened.");
    run(
      "UPDATE challans SET status='generated',verificationCode=?,paidAt=NULL WHERE id=?",
      token(),
      b.id,
    );
    note(
      f.student,
      "Finance reopened your challan. Check the new verification code.",
    );
    event("Reopened " + f.challanNumber);
    return {};
  }
  if (route === "POST /api/admin/schedule") {
    const start = Date.parse(b.start + ":00+05:00"),
      end = Date.parse(b.end + ":00+05:00");
    check(
      Number.isFinite(start) &&
        Number.isFinite(end) &&
        end > start &&
        end > now,
      "Choose a valid time range ending in the future.",
    );
    run(
      "UPDATE registrationWindows SET startTime=?,endTime=?,isOpen=1 WHERE semester=?",
      start,
      end,
      u.semester,
    );
    event("Updated semester " + u.semester + " registration period");
    return {};
  }
  if (route === "GET /api/admin/pulse") {
    const courses = await all(
      "SELECT c.id,c.code,c.title,c.totalSeats,c.enrolledCount,count(CASE WHEN r.status='registered' THEN 1 END) actual,count(CASE WHEN r.status='waitlisted' THEN 1 END) waiting FROM courses c LEFT JOIN registrations r ON r.course=c.id WHERE c.semester=? GROUP BY c.id ORDER BY waiting DESC,c.enrolledCount*1.0/c.totalSeats DESC,c.code",
      u.semester,
    );
    const activity = await all(
      "SELECT summary,stamp FROM (SELECT summary,stamp FROM events UNION ALL SELECT u.rollNumber||' paid '||f.challanNumber,f.paidAt FROM challans f JOIN users u ON u.id=f.student WHERE f.status='paid' UNION ALL SELECT u.rollNumber||' · '||r.status||' · '||c.code,r.createdAt FROM registrations r JOIN users u ON u.id=r.student JOIN courses c ON c.id=r.course UNION ALL SELECT u.rollNumber||' · '||a.status||' · '||e.title,coalesce(a.submittedAt,a.startedAt) FROM examAttempts a JOIN users u ON u.id=a.student JOIN exams e ON e.id=a.exam) ORDER BY stamp DESC LIMIT 10",
    );
    const fees = await one(
      "SELECT SUM(CASE WHEN status='paid' THEN amount ELSE 0 END) received,SUM(CASE WHEN status!='paid' THEN amount ELSE 0 END) pending FROM challans WHERE semester=?",
      u.semester,
    );
    return { courses, activity, fees, now };
  }
  if (route === "GET /api/draws" || route === "GET /api/admin/draws") {
    const list = await all(
      "SELECT d.id,d.course,c.title,c.code,d.capacity,d.deadline,d.settled,d.commitment,CASE WHEN d.settled IS NOT NULL THEN d.secret END reveal,(SELECT COUNT(*) FROM tickets WHERE draw=d.id) entries,(SELECT ticket FROM tickets WHERE draw=d.id AND student=?) mine FROM draws d JOIN courses c ON c.id=d.course WHERE c.semester=? ORDER BY d.id DESC",
      u.id,
      u.semester,
    );
    const proofs = await all(
      "SELECT t.draw,t.ticket,t.rank,t.outcome FROM tickets t JOIN draws d ON d.id=t.draw WHERE d.settled IS NOT NULL ORDER BY t.draw,t.rank",
    );
    return { list, proofs, now };
  }
  if (route === "POST /api/admin/draws") {
    const c = await one(
      "SELECT * FROM courses WHERE id=? AND semester=? AND enrolledCount=0",
      b.course,
      u.semester,
    );
    check(
      c &&
        !(await one(
          "SELECT id FROM registrations WHERE course=? AND status!='dropped'",
          b.course,
        )),
      "Select a course without enrollments or a queue.",
    );
    check(
      !(await one(
        "SELECT id FROM draws WHERE course=? AND settled IS NULL",
        c.id,
      )),
      "A draw is already open.",
    );
    const seconds = Number(b.seconds);
    check(
      Number.isInteger(seconds) && seconds >= 30 && seconds <= 604800,
      "Choose 30 seconds to 7 days.",
    );
    const w = await one(
      "SELECT * FROM registrationWindows WHERE semester=?",
      u.semester,
    );
    check(
      w.isOpen && now >= w.startTime && now + seconds * 1000 <= w.endTime,
      "Select a period inside the open registration window.",
    );
    const secret = token(),
      commitment = await sha(secret);
    run(
      "INSERT INTO draws(course,secret,commitment,capacity,deadline) VALUES(?,?,?,?,?)",
      c.id,
      secret,
      commitment,
      c.totalSeats,
      now + seconds * 1000,
    );
    event("Opened fair draw for " + c.code);
    return { commitment };
  }
  if (route === "POST /api/draws" || route === "POST /api/admin/settle") {
    const d = await one(
      "SELECT d.*,c.code,c.creditHours,c.semester,c.department FROM draws d JOIN courses c ON c.id=d.course WHERE d.id=? AND d.settled IS NULL",
      b.id,
    );
    check(
      d && d.semester === u.semester && d.department === u.department,
      "Draw closed or unavailable.",
    );
    const w = await one(
      "SELECT * FROM registrationWindows WHERE semester=?",
      u.semester,
    );
    check(
      w.isOpen && w.startTime <= now && w.endTime > now,
      "Registration is closed. Admin must reopen before allocation.",
    );
    const eligibility =
      "SELECT u.id,CASE WHEN f.status!='paid' OR f.id IS NULL THEN 'Fee unpaid' WHEN COALESCE((SELECT SUM(c.creditHours) FROM registrations r JOIN courses c ON r.course=c.id WHERE r.student=u.id AND r.status='registered' AND c.semester=u.semester),0)+?>18 THEN 'Credit limit' WHEN EXISTS(SELECT 1 FROM exams a JOIN exams z ON a.opensAt<z.opensAt+z.durationMinutes*60000 AND z.opensAt<a.opensAt+a.durationMinutes*60000 JOIN registrations r ON r.course=z.course WHERE a.course=? AND a.isDateSheetPublished=1 AND z.isDateSheetPublished=1 AND r.student=u.id AND r.status='registered') THEN 'Exam clash' ELSE '' END reason FROM users u LEFT JOIN challans f ON f.student=u.id AND f.semester=u.semester";
    if (u.role === "student") {
      check(now < d.deadline, "Application deadline passed.");
      const person = await one(
        eligibility + " WHERE u.id=?",
        d.creditHours,
        d.course,
        u.id,
      );
      check(!person.reason, person.reason);
      check(
        !(await one(
          "SELECT ticket FROM tickets WHERE draw=? AND student=?",
          d.id,
          u.id,
        )),
        "Already entered.",
      );
      const ticket = token();
      run(
        "INSERT INTO tickets(draw,student,ticket) VALUES(?,?,?)",
        d.id,
        u.id,
        ticket,
      );
      note(
        u.id,
        "Draw entry confirmed for " + d.code + " · " + ticket.slice(0, 8),
      );
      return { ticket };
    }
    check(now >= d.deadline, "Wait until the entry deadline.");
    const entries = await all(
      "SELECT t.ticket,p.id,p.reason FROM tickets t JOIN (" +
        eligibility +
        ") p ON p.id=t.student WHERE t.draw=?",
      d.creditHours,
      d.course,
      d.id,
    );
    await Promise.all(
      entries.map(
        async (x) => (x.score = await sha(d.secret + ":" + x.ticket)),
      ),
    );
    entries.sort((x, y) => x.score.localeCompare(y.score));
    let winners = 0;
    const decisions = entries.map((x, i) => {
      const status =
        x.reason || (winners < d.capacity ? "registered" : "waitlisted");
      if (status === "registered") winners++;
      return { student: x.id, status, rank: i + 1 };
    });
    const data = JSON.stringify(decisions);
    run(
      "UPDATE tickets SET (rank,outcome)=(SELECT json_extract(value,'$.rank'),json_extract(value,'$.status') FROM json_each(?) WHERE json_extract(value,'$.student')=tickets.student) WHERE draw=?",
      data,
      d.id,
    );
    run(
      "INSERT INTO registrations(student,course,status,createdAt) SELECT json_extract(value,'$.student'),?,json_extract(value,'$.status'),?+CAST(key AS INTEGER) FROM json_each(?) WHERE json_extract(value,'$.status') IN ('registered','waitlisted') ON CONFLICT(student,course) DO UPDATE SET status=excluded.status,createdAt=excluded.createdAt",
      d.course,
      now - entries.length,
      data,
    );
    run(
      "INSERT INTO notifications(student,message,createdAt) SELECT json_extract(value,'$.student'),?||json_extract(value,'$.status'),? FROM json_each(?)",
      d.code + " · Draw outcome · ",
      now,
      data,
    );
    run("UPDATE courses SET enrolledCount=? WHERE id=?", winners, d.course);
    run("UPDATE draws SET settled=? WHERE id=?", now, d.id);
    event(
      d.code +
        " draw completed · " +
        winners +
        " seats from " +
        entries.length +
        " applications",
    );
    return { winners };
  }
}
