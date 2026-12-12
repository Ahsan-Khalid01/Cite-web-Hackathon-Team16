import { backup, DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile();
const source = process.env.CAMPUS_DB || "campus.db";
const output = process.argv[2];
if (!output || existsSync(output))
  throw Error("Choose a fresh output filename.");
const db = new DatabaseSync(source, { readOnly: true });
await backup(db, output);
db.close();
const copy = new DatabaseSync(output, { readOnly: true });
if (copy.prepare("PRAGMA quick_check").get().quick_check !== "ok")
  throw Error("Backup check failed.");
copy.close();
console.log("Verified backup", output);
