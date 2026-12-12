import { one, run, all, transaction, check, paid, fee } from "./db.js";
const exam = (id) => one("SELECT * FROM exams WHERE id=?", id);
const roster =
  "SELECT e.*,c.title courseName,c.code FROM exams e JOIN courses c ON c.id=e.course";
const levels = [
  [85, "A", 4],
  [80, "A-", 3.7],
  [75, "B+", 3.3],
  [70, "B", 3],
  [65, "B-", 2.7],
  [60, "C+", 2.3],
  [55, "C", 2],
  [50, "D", 1],
  [0, "F", 0],
];
const grade = (marks, total) =>
  levels.find(([min]) => marks * 100 >= min * total);
function conflict(e, others) {
  for (const other of others) {
    if (
      e.id === other.id ||
      e.opensAt >= other.opensAt + other.durationMinutes * 60000 ||
      other.opensAt >= e.opensAt + e.durationMinutes * 60000
    )
      continue;
    const reason =
      e.room.toLowerCase() === other.room.toLowerCase()
        ? "Room clash"
        : e.course === other.course ||
            one(
              "SELECT 1 FROM registrations a JOIN registrations b ON a.student=b.student WHERE a.course=? AND b.course=? AND a.status='registered' AND b.status='registered'",
              e.course,
              other.course,
            )
          ? "Student clash"
          : "";
    check(
      !reason,
      reason + " with " + other.title + ". Change time or room.",
      409,
    );
  }
}
function create(b) {
  const id = +b.id || 0,
    prev = id ? exam(id) : null;
  check(!id || prev, "Exam unavailable.");
  const course = Number(b.course),
    title = b.title.trim(),
    room = b.room.trim().replace(/\s+/g, " "),
    type = b.type;
  check(
    one("SELECT id FROM courses WHERE id=?", course) &&
      (!prev || prev.course === course),
    "Invalid course.",
  );
  const opensAt = Date.parse(b.date + "T" + b.startTime + ":00+05:00"),
    durationMinutes = Number(b.durationMinutes);
  check(
    title &&
      room &&
      ["midterm", "final"].includes(type) &&
      Number.isFinite(opensAt) &&
      Number.isInteger(durationMinutes) &&
      durationMinutes >= 1 &&
      durationMinutes <= 300,
    "Check title, room, date and duration.",
  );
  const closesAt = b.close
    ? Date.parse(b.close + ":00+05:00")
    : opensAt + durationMinutes * 60000;
  check(
    closesAt >= opensAt + durationMinutes * 60000,
    "Close time must allow the full duration.",
  );
  const questions = b.questions ?? JSON.parse(prev?.questions || "[]");
  check(
    Array.isArray(questions) &&
      (!questions.length || questions.length >= 10) &&
      questions.length <= 100,
    "Enter 10–100 questions for online exams.",
  );
  let total = 0;
  for (const q of questions) {
    check(
      typeof q.text === "string" &&
        q.text.trim() &&
        Array.isArray(q.options) &&
        q.options.length === 4 &&
        q.options.every((o) => typeof o === "string" && o.trim()) &&
        new Set(q.options).size === 4 &&
        [0, 1, 2, 3].includes(q.key) &&
        Number.isInteger(q.marks) &&
        q.marks > 0 &&
        q.marks <= 100,
      "Check question text, four distinct options, key and marks.",
    );
    total += q.marks;
  }
  conflict(
    { id, course, room, opensAt, durationMinutes },
    all("SELECT * FROM exams"),
  );
  const args = [
    course,
    title,
    type,
    b.date,
    b.startTime,
    durationMinutes,
    room,
    total,
    JSON.stringify(questions),
    opensAt,
    closesAt,
  ];
  if (!id)
    return run(
      "INSERT INTO exams(course,title,type,date,startTime,durationMinutes,room,totalMarks,questions,opensAt,closesAt) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
      ...args,
    );
  check(
    !one("SELECT id FROM examAttempts WHERE exam=?", id),
    "This exam has attempts. Scheduling and questions are locked.",
  );
  run(
    "UPDATE exams SET course=?,title=?,type=?,date=?,startTime=?,durationMinutes=?,room=?,totalMarks=?,questions=?,opensAt=?,closesAt=?,revised=isDateSheetPublished WHERE id=?",
    ...args,
    id,
  );
  if (prev.isDateSheetPublished)
    run(
      "INSERT INTO notifications(student,message,createdAt) SELECT student,?,? FROM registrations WHERE course=? AND status='registered'",
      "Revised · " + title + " · " + b.date + " " + b.startTime + " · " + room,
      Date.now(),
      course,
    );
  return {};
}
function publish() {
  const list = all("SELECT * FROM exams");
  for (const e of list) conflict(e, list);
  run("UPDATE exams SET isDateSheetPublished=1");
  return {};
}
const deadline = (a, e) =>
  Math.min(a.startedAt + e.durationMinutes * 60000, e.closesAt);
function record(e, student, score) {
  const semester = one(
    "SELECT semester FROM courses WHERE id=?",
    e.course,
  ).semester;
  run(
    "INSERT INTO results(exam,student,marks,grade,semester,publishedAt) VALUES(?,?,?,?,?,?) ON CONFLICT(exam,student) DO UPDATE SET marks=excluded.marks,grade=excluded.grade",
    e.id,
    student,
    score,
    grade(score, e.totalMarks)[1],
    semester,
    e.isResultPublished ? Date.now() : null,
  );
}
function finish(a, e, auto) {
  const answers = JSON.parse(a.answers);
  const score = JSON.parse(e.questions).reduce(
    (sum, q, i) => sum + (answers[i] === q.key ? q.marks : 0),
    0,
  );
  run(
    "UPDATE examAttempts SET score=?,status=?,submittedAt=? WHERE id=?",
    score,
    auto ? "auto-submitted" : "submitted",
    auto ? deadline(a, e) : Date.now(),
    a.id,
  );
  record(e, a.student, score);
}
export function expire() {
  const expired = all(
    "SELECT a.* FROM examAttempts a JOIN exams e ON e.id=a.exam WHERE a.status='in progress' AND min(a.startedAt+e.durationMinutes*60000,e.closesAt)<=?",
    Date.now(),
  );
  for (const a of expired)
    transaction(() => {
      const current = one(
        "SELECT * FROM examAttempts WHERE id=? AND status='in progress'",
        a.id,
      );
      if (current) finish(current, exam(a.exam), true);
    });
}
function attempt(action, u, b) {
  paid(u);
  const e = exam(b.exam),
    now = Date.now();
  check(
    e?.isDateSheetPublished &&
      e.totalMarks &&
      one(
        "SELECT id FROM registrations WHERE course=? AND student=? AND status='registered'",
        e.course,
        u.id,
      ),
    "Exam unavailable for this account.",
    403,
  );
  let a = one(
    "SELECT * FROM examAttempts WHERE exam=? AND student=?",
    e.id,
    u.id,
  );
  check(
    now >= e.opensAt && now < e.closesAt && !e.isResultPublished,
    "Exam window closed.",
    409,
  );
  if (!a && action === "start") {
    run(
      "INSERT INTO examAttempts(exam,student,answers,startedAt,status) VALUES(?,?,'{}',?,'in progress')",
      e.id,
      u.id,
      now,
    );
    a = one(
      "SELECT * FROM examAttempts WHERE exam=? AND student=?",
      e.id,
      u.id,
    );
  }
  check(
    a?.status === "in progress" && now < deadline(a, e),
    "Attempt closed or already submitted.",
    409,
  );
  const questions = JSON.parse(e.questions);
  if (action === "start")
    return {
      title: e.title,
      deadline: deadline(a, e),
      now,
      answers: JSON.parse(a.answers),
      questions: questions.map(({ text, options, marks }) => ({
        text,
        options,
        marks,
      })),
    };
  if (action === "save") {
    check(
      Number.isInteger(b.index) &&
        questions[b.index] &&
        [0, 1, 2, 3].includes(b.answer),
      "Invalid choice.",
    );
    const answers = JSON.parse(a.answers);
    answers[b.index] = b.answer;
    run(
      "UPDATE examAttempts SET answers=? WHERE id=?",
      JSON.stringify(answers),
      a.id,
    );
  } else finish(a, e, false);
  return {};
}
function transcript(u) {
  const rows = all(
    "SELECT r.semester,c.code,c.title,c.creditHours,e.title examTitle,e.totalMarks,r.marks,r.grade FROM results r JOIN exams e ON e.id=r.exam JOIN courses c ON c.id=e.course WHERE r.student=? AND r.publishedAt IS NOT NULL AND e.isResultPublished=1 ORDER BY r.semester,c.code,e.opensAt",
    u.id,
  );
  const semesters = [];
  let cumulative = 0,
    hours = 0;
  for (const semester of new Set(rows.map((r) => r.semester))) {
    const items = rows.filter((r) => r.semester === semester);
    let credits = 0,
      points = 0;
    for (const code of new Set(items.map((r) => r.code))) {
      const exams = items.filter((r) => r.code === code);
      const sum = (k) => exams.reduce((n, r) => n + r[k], 0);
      credits += exams[0].creditHours;
      points +=
        grade(sum("marks"), sum("totalMarks"))[2] * exams[0].creditHours;
    }
    cumulative += points;
    hours += credits;
    semesters.push({
      semester,
      items,
      gpa: (points / credits).toFixed(2),
      cgpa: (cumulative / hours).toFixed(2),
    });
  }
  return { semesters, levels, cgpa: semesters.at(-1)?.cgpa || "—" };
}
export function academics(route, u, b, q) {
  if (!/exams|results|datesheet/.test(route)) return;
  expire();
  switch (route) {
    case "GET /api/admin/exams":
      return all(roster + " ORDER BY opensAt").map(
        ({ questions, ...rest }) => rest,
      );
    case "POST /api/admin/exams":
      return transaction(() => create(b));
    case "PATCH /api/admin/datesheet/publish":
      return transaction(publish);
    case "GET /api/exams/datesheet/my":
      return {
        blocked: fee(u)?.status !== "paid",
        now: Date.now(),
        list: all(
          "SELECT e.id,e.title,e.date,e.startTime,e.durationMinutes,e.type,e.room,e.totalMarks,e.opensAt,e.closesAt,e.revised,e.isResultPublished,c.code,c.title courseName,a.status FROM exams e JOIN courses c ON c.id=e.course JOIN registrations r ON r.course=c.id LEFT JOIN examAttempts a ON a.exam=e.id AND a.student=r.student WHERE r.student=? AND r.status='registered' AND e.isDateSheetPublished=1 ORDER BY e.opensAt",
          u.id,
        ),
      };
    case "POST /api/exams/start":
    case "POST /api/exams/save":
    case "POST /api/exams/submit":
      return transaction(() => attempt(route.split("/").pop(), u, b));
    case "GET /api/results/my":
    case "GET /api/results/cgpa":
      return transcript(u);
    case "GET /api/admin/results":
      return all(
        "SELECT r.id,r.marks,r.grade,e.title,e.totalMarks,e.id exam,u.rollNumber,u.name,a.status FROM results r JOIN exams e ON r.exam=e.id JOIN users u ON u.id=r.student JOIN examAttempts a ON a.exam=e.id AND a.student=u.id WHERE e.course=? ORDER BY e.id,u.name",
        q.get("course"),
      );
    case "PATCH /api/admin/results/publish":
      return transaction(() => {
        check(
          one("SELECT id FROM results WHERE exam=?", b.exam),
          "No graded attempts yet.",
        );
        check(
          !one(
            "SELECT id FROM examAttempts WHERE exam=? AND status='in progress'",
            b.exam,
          ),
          "Wait for active attempts to finish.",
        );
        run("UPDATE exams SET isResultPublished=1 WHERE id=?", b.exam);
        run(
          "UPDATE results SET publishedAt=? WHERE exam=?",
          Date.now(),
          b.exam,
        );
        return {};
      });
    case "PATCH /api/admin/results":
      return transaction(() => {
        const r = one("SELECT * FROM results WHERE id=?", b.id);
        check(r, "Result unavailable.");
        const e = exam(r.exam),
          score = Number(b.marks);
        check(
          b.marks !== "" && score >= 0 && score <= e.totalMarks,
          "Marks outside valid range.",
        );
        record(e, r.student, score);
        return {};
      });
  }
}
