import { fixture } from "./fixture.js";
import assert from "node:assert/strict";
await fixture(async (login) => {
  const admin = await login(0),
    student = await login(1);
  assert.equal((await student("admin/export?type=fees")).status, 403);
  const create = await admin("admin/students", {
    name: "Hamza Ahmed",
    roll: "FA26-BCS-150",
    password: "Test@778",
    amount: 95000,
    due: "2030-01-01",
  });
  assert.equal(create.status, 200);
  for (const term of ["Hamza Ahmed", "FA26-bcs-150", create.data.number]) {
    const args = "status=generated&search=" + encodeURIComponent(term);
    const f = await admin("admin/fees?" + args);
    assert.equal(f.data.total, 1);
    const out = await admin("admin/export?type=fees&" + args);
    assert.equal(out.data.trim().split("\n").length, 2);
    assert.match(out.data, /Hamza Ahmed/);
  }
  for (const [report, count] of [
    ["fees", 56],
    ["roster&course=7", 4],
    ["results&course=11", 1],
  ]) {
    const out = await admin("admin/export?type=" + report);
    assert.equal(out.data.trim().split("\n").length, count + 1);
    const preview = await admin("admin/export?preview=1&type=" + report);
    assert.equal(preview.data.rows.length, count + 1);
  }
  console.log(
    "PASS: filtered challan search, access control, CSV and Excel previews",
  );
});
