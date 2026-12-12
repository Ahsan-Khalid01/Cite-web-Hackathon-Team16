import { DatabaseSync } from "node:sqlite";
import { randomBytes, scryptSync } from "node:crypto";
export const db = new DatabaseSync(process.env.CAMPUS_DB || "campus.db");
db.exec(
  "PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000",
);
export const all = (sql, ...args) => db.prepare(sql).all(...args);
export const one = (sql, ...args) => db.prepare(sql).get(...args);
export const run = (sql, ...args) => db.prepare(sql).run(...args);
export const token = () => randomBytes(12).toString("hex").toUpperCase();
export const hash = (p) => {
  const salt = token();
  return salt + ":" + scryptSync(p, salt, 64).toString("hex");
};
export function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export const fee = (u) =>
  one(
    "SELECT * FROM challans WHERE student=? AND semester=?",
    u.id,
    u.semester,
  );
export const paid = (u) =>
  check(
    fee(u)?.status === "paid",
    "Fee unpaid or rejected. Check your challan first.",
    403,
  );
