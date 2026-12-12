import { fixture } from "./fixture.js";
import assert from "node:assert/strict";
await fixture(async (login, one) => {
  const clients = await Promise.all(
    Array.from({ length: 50 }, (_, i) => login(i + 6)),
  );
  const start = performance.now();
  const responses = await Promise.all(
    clients.map((call) => call("registrations", { course: 8 })),
  );
  const successes = responses.filter(
    (r) => r.data.status === "registered",
  ).length;
  const full = responses.filter(
    (r) => r.status === 409 && r.data.error.startsWith("Course full"),
  ).length;
  const seats = one(
    "SELECT enrolledCount FROM courses WHERE id=8",
  ).enrolledCount;
  const rows = one(
    "SELECT count(*) n FROM registrations WHERE course=8 AND status='registered'",
  ).n;
  console.log(
    "CS248 | 50 parallel HTTP requests |",
    successes,
    "succeeded |",
    full,
    "full |",
    rows,
    "rows |",
    seats,
    "seats |",
    Math.round(performance.now() - start),
    "ms",
  );
  assert.deepEqual([successes, full, seats, rows], [5, 45, 5, 5]);
});
