// Dedicated single-instance entry point. Never reseed an existing volume.
import { existsSync } from "node:fs";
import { isAbsolute } from "node:path";
if (existsSync(".env")) process.loadEnvFile();
const { CAMPUS_DB, ADMIN_PASSWORD, STUDENT_PASSWORD, PUBLIC_ORIGIN } =
  process.env;
if (
  !CAMPUS_DB ||
  !isAbsolute(CAMPUS_DB) ||
  !PUBLIC_ORIGIN?.startsWith("https://") ||
  new URL(PUBLIC_ORIGIN).origin !== PUBLIC_ORIGIN
)
  throw Error(
    "Set absolute CAMPUS_DB and HTTPS PUBLIC_ORIGIN without a trailing slash.",
  );
process.env.HOSTED = "1";
process.env.HOST = "0.0.0.0";
const { db, one } = await import("./db.js");
if (!one("SELECT 1 FROM sqlite_master WHERE type='table'")) {
  if (
    ![ADMIN_PASSWORD, STUDENT_PASSWORD].every(
      (s) => s?.length >= 16 && s.length <= 150,
    ) ||
    ADMIN_PASSWORD === STUDENT_PASSWORD
  )
    throw Error(
      "Configure different 16–150 character admin and student demo passwords.",
    );
  process.env.INIT_EMPTY = "1";
  await import("./seed.js");
  delete process.env.INIT_EMPTY;
}
if (
  !one("SELECT 1 FROM users WHERE role='admin'") ||
  one("PRAGMA quick_check").quick_check !== "ok"
)
  throw Error("Database requires review. No automatic reset.");
await import("./server.js");
