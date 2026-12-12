import { one, all, run, check, transaction, paid } from "./db.js";
const windowFor = (sem) =>
  one("SELECT * FROM registrationWindows WHERE semester=?", sem);
const credits = (id) =>
  one(
    "SELECT COALESCE(SUM(creditHours),0) n FROM registrations r JOIN courses c ON r.course=c.id WHERE student=? AND status='registered' AND c.semester=(SELECT semester FROM users WHERE id=student)",
    id,
  ).n;
const course = (id) => one("SELECT * FROM courses WHERE id=?", id);
function open(u) {
  const w = windowFor(u.semester);
  check(
    w?.isOpen && Date.now() >= w.startTime && Date.now() < w.endTime,
    "Registration window closed.",
    403,
  );
}
// Enrollment can change after a schedule was published.
function clashes(u, c) {
  return one(
    "SELECT 1 FROM exams a JOIN exams b ON a.opensAt<b.opensAt+b.durationMinutes*60000 AND b.opensAt<a.opensAt+a.durationMinutes*60000 JOIN registrations r ON r.course=b.course WHERE a.course=? AND a.isDateSheetPublished=1 AND b.isDateSheetPublished=1 AND r.student=? AND r.status='registered' LIMIT 1",
    c.id,
    u.id,
  );
}
function available(u, c) {
  return credits(u.id) + c.creditHours <= 18;
}
function reserve(id) {
  return run(
    "UPDATE courses SET enrolledCount=enrolledCount+1 WHERE id=? AND enrolledCount<totalSeats",
    id,
  ).changes;
}
export function promote(id) {
  const c = course(id);
  for (const r of all(
    "SELECT r.id,r.student FROM registrations r JOIN users u ON u.id=r.student JOIN challans f ON f.student=u.id AND f.semester=u.semester WHERE course=? AND r.status='waitlisted' AND f.status='paid' ORDER BY r.createdAt,r.id",
    id,
  )) {
    if (!available({ id: r.student }, c) || clashes({ id: r.student }, c))
      continue;
    if (!reserve(id)) break;
    run("UPDATE registrations SET status='registered' WHERE id=?", r.id);
    run(
      "INSERT INTO notifications(student,message,createdAt) VALUES(?,?,?)",
      r.student,
      "Waitlist update · You now have a seat in " + c.code,
      Date.now(),
    );
  }
}
function join(u, b) {
  if (
    b.course &&
    one("SELECT id FROM draws WHERE course=? AND settled IS NULL", b.course)
  )
    check(
      false,
      "This course is reserved for a fair draw. Open Seat draws.",
      409,
    );
  open(u);
  paid(u);
  const c = course(b.course);
  check(
    c && c.department === u.department && c.semester === u.semester,
    "Course unavailable.",
  );
  check(
    !one(
      "SELECT id FROM registrations WHERE student=? AND course=? AND status!='dropped'",
      u.id,
      c.id,
    ),
    "You already registered or joined this queue.",
    409,
  );
  check(!clashes(u, c), "This course overlaps your published exam schedule.");
  check(available(u, c), "This exceeds your 18 credit hour limit.");
  const waiting = b.wait === true;
  if (waiting)
    check(
      c.enrolledCount === c.totalSeats,
      "Seats are available. Register directly.",
    );
  else check(reserve(c.id), "Course full. Join the waitlist.", 409);
  const status = waiting ? "waitlisted" : "registered";
  run(
    "INSERT INTO registrations(student,course,status,createdAt) VALUES(?,?,?,?) ON CONFLICT(student,course) DO UPDATE SET status=excluded.status,createdAt=excluded.createdAt",
    u.id,
    c.id,
    status,
    Date.now(),
  );
  return { status };
}
function drop(u, b) {
  open(u);
  const r = one(
    "SELECT * FROM registrations WHERE id=? AND student=? AND status!='dropped'",
    b.id,
    u.id,
  );
  check(r, "Registration unavailable.");
  check(
    !one(
      "SELECT a.id FROM examAttempts a JOIN exams e ON e.id=a.exam WHERE a.student=? AND e.course=? AND a.status=?",
      u.id,
      r.course,
      "in progress",
    ),
    "Finish your active exam before dropping.",
  );
  run("UPDATE registrations SET status='dropped' WHERE id=?", r.id);
  if (r.status === "registered") {
    run(
      "UPDATE courses SET enrolledCount=enrolledCount-1 WHERE id=?",
      r.course,
    );
    promote(r.course);
    for (const other of all(
      "SELECT course FROM registrations WHERE student=? AND status='waitlisted'",
      u.id,
    ))
      promote(other.course);
  }
  return {};
}
function manage(b) {
  if (
    b.id &&
    one("SELECT id FROM draws WHERE course=? AND settled IS NULL", b.id)
  )
    check(
      false,
      "This course is reserved for a fair draw. Open Seat draws.",
      409,
    );
  const seats = Number(b.totalSeats),
    hours = Number(b.creditHours);
  const code = b.code.trim().toUpperCase(),
    title = b.title.trim();
  check(
    /^[A-Z][A-Z0-9-]{1,14}$/.test(code) && title && title.length <= 90,
    "Enter a valid code and title.",
  );
  check(
    Number.isInteger(seats) &&
      seats > 0 &&
      seats <= 10000 &&
      Number.isInteger(hours) &&
      hours > 0 &&
      hours <= 6,
    "Check seats and credit hours.",
  );
  check(
    !one("SELECT id FROM courses WHERE code=? AND id!=?", code, b.id || 0),
    "Code already in use.",
  );
  if (!b.id)
    return run(
      "INSERT INTO courses(code,title,creditHours,semester,department,totalSeats) VALUES(?,?,?,4,'CS',?)",
      code,
      title,
      hours,
      seats,
    );
  const c = course(b.id);
  check(c && seats >= c.enrolledCount, "Capacity cannot be below enrollment.");
  check(
    hours === c.creditHours || !c.enrolledCount,
    "Credit hours are locked after enrollment.",
  );
  run(
    "UPDATE courses SET code=?,title=?,creditHours=?,totalSeats=? WHERE id=?",
    code,
    title,
    hours,
    seats,
    b.id,
  );
  promote(b.id);
  return {};
}
function stats() {
  const count = (sql, ...params) =>
    one("SELECT count(*) n FROM " + sql, ...params).n;
  const total = count("users WHERE role='student'"),
    paid = count("challans WHERE status='paid'");
  return {
    total,
    paid,
    unpaid: total - paid,
    today: count(
      "registrations WHERE status='registered' AND createdAt>=?",
      Math.floor((Date.now() + 18000000) / 86400000) * 86400000 - 18000000,
    ),
    near: count("courses WHERE enrolledCount>=0.8*totalSeats"),
    window: windowFor(4),
  };
}
export function registration(route, u, b, q) {
  switch (route) {
    case "GET /api/courses":
    case "GET /api/registrations/my":
      return {
        courses: all(
          "SELECT c.*,r.id registration,r.status,(SELECT id FROM draws WHERE course=c.id AND settled IS NULL) draw,CASE WHEN r.status='waitlisted' THEN (SELECT COUNT(*) FROM registrations p WHERE p.course=c.id AND p.status='waitlisted' AND (p.createdAt<r.createdAt OR (p.createdAt=r.createdAt AND p.id<=r.id))) END position,(SELECT count(*) FROM registrations w WHERE w.course=c.id AND w.status='waitlisted') waiting FROM courses c LEFT JOIN registrations r ON c.id=r.course AND r.student=? AND r.status!='dropped' WHERE c.semester=? AND c.department=? ORDER BY code",
          u.id,
          u.semester,
          u.department,
        ),
        credits: credits(u.id),
        window: windowFor(u.semester),
        notes: all(
          "SELECT * FROM notifications WHERE student=? ORDER BY id DESC LIMIT 8",
          u.id,
        ),
      };
    case "POST /api/registrations":
      return transaction(() => join(u, b));
    case "DELETE /api/registrations":
      return transaction(() => drop(u, b));
    case "GET /api/admin/courses":
      return all("SELECT * FROM courses ORDER BY semester DESC,code");
    case "POST /api/admin/courses":
      return transaction(() => manage(b));
    case "GET /api/admin/stats":
      return stats();
    case "PATCH /api/admin/window":
      check(typeof b.open === "boolean", "Select window status.");
      run(
        "UPDATE registrationWindows SET isOpen=?,startTime=?,endTime=? WHERE semester=4",
        +b.open,
        Date.now(),
        Date.now() + 30 * 86400000,
      );
      return {};
    case "GET /api/admin/students": {
      const word = "%" + (q.get("search") || "") + "%";
      const page = Math.max(1, parseInt(q.get("p")) || 1);
      const from =
        " FROM users u JOIN challans f ON f.student=u.id WHERE role='student' AND (name LIKE ? OR rollNumber LIKE ?)";
      return {
        rows: all(
          "SELECT name,rollNumber,defaulter,status" +
            from +
            " ORDER BY name LIMIT 12 OFFSET ?",
          word,
          word,
          (page - 1) * 12,
        ),
        total: one("SELECT count(*) n" + from, word, word).n,
        page,
      };
    }
    case "GET /api/admin/roster":
      return all(
        "SELECT name,rollNumber,status,createdAt FROM registrations r JOIN users u ON u.id=r.student WHERE course=? AND status!='dropped' ORDER BY createdAt,r.id",
        q.get("course"),
      );
  }
}
