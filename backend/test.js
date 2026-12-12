import assert from "node:assert/strict";
import { fixture } from "./fixture.js";
await fixture(async (login, one, run) => {
  const [admin, a, b, c, d, e, f] = await Promise.all(
    [0, 1, 2, 3, 4, 7, 8].map(login),
  );
  const join = (client, course) => client("registrations", { course });
  assert.equal((await join(b, 8)).status, 403);
  assert.equal((await a("admin/stats")).status, 403);
  assert.equal((await a("fees/my-challan?student=2")).data.student, 1);
  assert.equal((await join(a, 8)).status, 400);
  const payments = await Promise.all([b("fees/pay", {}), b("fees/pay", {})]);
  assert.deepEqual(payments.map((x) => x.status).sort(), [200, 409]);
  const fee = (await b("fees/my-challan")).data;
  assert.equal(
    (await b("fees/verify?number=" + fee.challanNumber + "&code=FAKE")).data
      .status,
    "invalid",
  );
  assert.equal(
    (
      await b(
        "fees/verify?number=" +
          fee.challanNumber +
          "&code=" +
          fee.verificationCode,
      )
    ).data.status,
    "paid",
  );
  assert.equal((await join(b, 8)).status, 200);
  assert.equal((await join(b, 8)).status, 409);
  const id = one(
    "SELECT id FROM registrations WHERE student=4 AND course=7",
  ).id;
  assert.equal((await f("registrations", { id }, "DELETE")).status, 400);
  assert.equal((await d("registrations", { id }, "DELETE")).status, 200);
  assert.equal(
    one("SELECT status FROM registrations WHERE student=7 AND course=7").status,
    "registered",
  );
  await admin("admin/window", { open: false }, "PATCH");
  assert.equal((await join(f, 8)).status, 403);
  console.log(
    "PASS: roles, ownership, payment, verification, credits, duplicate, promotion, window",
  );
  const create = {
    course: 2,
    title: "Test",
    type: "final",
    date: one("SELECT date FROM exams WHERE id=3").date,
    startTime: one("SELECT startTime FROM exams WHERE id=3").startTime,
    durationMinutes: 30,
    room: "Other",
  };
  assert.match(
    (await admin("admin/exams", create)).data.error,
    /Student clash/,
  );
  assert.match(
    (await admin("admin/datesheet/publish", {}, "PATCH")).data.error,
    /Room clash/,
  );
  assert.equal((await c("exams/start", { exam: 1 })).status, 403);
  assert.equal((await f("exams/start", { exam: 1 })).status, 403);
  const start = await a("exams/start", { exam: 1 });
  assert.equal(start.status, 200);
  assert.ok(!("key" in start.data.questions[0]));
  await a("exams/save", { exam: 1, index: 0, answer: 1 });
  const refresh = await a("exams/start", { exam: 1 });
  assert.equal(start.data.deadline, refresh.data.deadline);
  assert.equal(refresh.data.answers[0], 1);
  assert.equal((await a("exams/submit", { exam: 1 })).status, 200);
  assert.equal((await a("exams/start", { exam: 1 })).status, 409);
  assert.equal(
    one("SELECT score FROM examAttempts WHERE student=1 AND exam=1").score,
    2,
  );
  assert.equal((await b("exams/start", { exam: 1 })).status, 200);
  run(
    "UPDATE examAttempts SET startedAt=? WHERE student=2 AND exam=1",
    Date.now() - 610000,
  );
  assert.equal((await b("exams/submit", { exam: 1 })).status, 409);
  assert.equal(
    one("SELECT status FROM examAttempts WHERE student=2 AND exam=1").status,
    "auto-submitted",
  );
  assert.equal(
    (await a("results/my")).data.semesters.some((s) => s.semester === 4),
    false,
  );
  await admin("admin/results/publish", { exam: 1 }, "PATCH");
  const rid = one("SELECT id FROM results WHERE student=1 AND exam=1").id;
  assert.equal((await a("results/my")).data.semesters.at(-1).gpa, "0.00");
  await admin("admin/results", { id: rid, marks: 20 }, "PATCH");
  assert.equal((await a("results/my")).data.semesters.at(-1).gpa, "4.00");
  assert.equal(
    (await b("results/my?student=1")).data.semesters.at(-1).gpa,
    "0.00",
  );
  console.log(
    "PASS: clashes, eligibility, hidden keys, resume, grading, expiry, GPA, ownership",
  );
  assert.equal(
    (await admin("admin/students?search=SP26-BCS-003")).data.rows.length,
    1,
  );
  assert.equal((await admin("admin/fees?status=generated")).data.total, 1);
  assert.equal((await admin("admin/fees", { id: 2 }, "PATCH")).status, 200);
  assert.equal((await b("fees/pay", {})).status, 409);
  assert.equal(
    (
      await admin("admin/courses", {
        id: 7,
        title: "Information Security",
        code: "CS247",
        totalSeats: 2,
        creditHours: 3,
      })
    ).status,
    400,
  );
  const draft = one("SELECT * FROM exams WHERE id=7");
  const updated = { ...draft, date: "2035-12-20", questions: [] };
  assert.equal((await admin("admin/exams", updated)).status, 200);
  assert.equal(
    (await admin("admin/datesheet/publish", {}, "PATCH")).status,
    200,
  );
  assert.equal(
    (await admin("admin/exams", { ...updated, room: "Changed" })).status,
    200,
  );
  assert.ok(
    one(
      "SELECT id FROM notifications WHERE student=1 AND message LIKE 'Revised%'",
    ),
  );
  assert.equal(
    (await a("exams/datesheet/my")).data.list.find((x) => x.id === 7).revised,
    1,
  );
  await a("auth/logout", {});
  assert.equal((await a("auth/me")).status, 401);
  console.log(
    "PASS: pagination, rejection, capacity guard, revisions, notifications, logout",
  );
});
