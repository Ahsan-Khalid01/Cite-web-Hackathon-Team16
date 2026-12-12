// Run destructive scenarios only on an isolated database and ephemeral port.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
export async function fixture(test) {
  const dir = mkdtempSync(join(tmpdir(), "campus-"));
  process.env.CAMPUS_DB = join(dir, "demo.db");
  process.env.PORT = "0";
  process.env.HOSTED = "0";
  process.env.NODE_ENV = "test";
  process.env.HOST = "127.0.0.1";
  await import("./seed.js");
  const { server } = await import("./server.js");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  async function login(i) {
    let cookie = "";
    async function call(path, body, method = body ? "POST" : "GET") {
      const res = await fetch(base + "/api/" + path, {
        method,
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.headers.has("set-cookie"))
        cookie = res.headers.get("set-cookie").split(";")[0];
      return {
        status: res.status,
        data: res.headers.get("content-type")?.startsWith("text/csv")
          ? await res.text()
          : await res.json(),
      };
    }
    const res = await call("auth/login", {
      login: i ? "SP26-BCS-" + String(i).padStart(3, "0") : "ADMIN",
      password: i ? "Study@26" : "Manage@26",
    });
    if (res.status !== 200) throw Error("Login failed");
    return call;
  }
  const { db, one, run } = await import("./db.js");
  try {
    await test(login, one, run);
  } finally {
    server.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
