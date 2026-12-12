import assert from "node:assert/strict";
import { fixture } from "./fixture.js";
await fixture(async (login, one, run) => {
  const [a, b, c, d] = await Promise.all([0, 8, 9, 2].map(login));
  const ok = async (p) => {
    const r = await p;
    assert.equal(r.status, 200, JSON.stringify(r.data));
    return r.data;
  };
  await ok(
    a("admin/students", {
      name: "Demo Noor",
      roll: "FA26-TEST-100",
      amount: 38500,
      due: "2030-01-01",
      password: "Demo@123",
    }),
  );
  assert.equal(
    one(
      "SELECT amount FROM challans JOIN users ON users.id=student WHERE rollNumber='FA26-TEST-100'",
    ).amount,
    38500,
  );
  await ok(a("admin/fees", { id: 2 }, "PATCH"));
  await ok(a("admin/reissue", { id: 2 }));
  assert.equal((await ok(d("fees/my-challan"))).status, "generated");
  await ok(
    a("admin/courses", {
      code: "TEST1",
      title: "Fair scheduling",
      totalSeats: 1,
      creditHours: 3,
    }),
  );
  const course = one("SELECT id FROM courses WHERE code='TEST1'").id;
  await ok(a("admin/draws", { course, seconds: 30 }));
  const id = one("SELECT id FROM draws").id;
  assert.equal((await b("registrations", { course })).status, 409);
  assert.equal((await d("draws", { id })).status, 400);
  await ok(b("draws", { id }));
  await ok(c("draws", { id }));
  assert.equal((await b("draws", { id })).status, 400);
  assert.equal((await a("admin/settle", { id })).status, 400);
  const initial = (await ok(c("draws"))).list[0];
  assert.equal(initial.reveal, null);
  run("UPDATE draws SET deadline=? WHERE id=?", Date.now() - 100, id);
  assert.equal((await ok(a("admin/settle", { id }))).winners, 1);
  const { list, proofs } = await ok(b("draws"));
  const sha = async (s) =>
    Buffer.from(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ).toString("hex");
  assert.equal(await sha(list[0].reveal), initial.commitment);
  assert.ok(
    (await sha(list[0].reveal + ":" + proofs[0].ticket)) <
      (await sha(list[0].reveal + ":" + proofs[1].ticket)),
  );
  assert.deepEqual(
    proofs.map((p) => p.outcome),
    ["registered", "waitlisted"],
  );
  const winner = one(
    "SELECT * FROM registrations WHERE course=? AND status='registered'",
    course,
  );
  await ok(
    (winner.student === 8 ? b : c)(
      "registrations",
      { id: winner.id },
      "DELETE",
    ),
  );
  assert.equal(
    one(
      "SELECT student FROM registrations WHERE course=? AND status='registered'",
      course,
    ).student,
    winner.student === 8 ? 9 : 8,
  );
  assert.equal(
    (await ok(a("admin/pulse"))).courses.some(
      (c) => c.enrolledCount !== c.actual,
    ),
    false,
  );
  console.log(
    "PASS: provisioning, rejection recovery, draw locks, eligibility, deadline, hash proof, enrollment, promotion and reconciliation",
  );
});
