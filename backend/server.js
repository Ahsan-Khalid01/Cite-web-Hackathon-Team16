import { feesPage, csvReport } from "./reports.js";
import { extra } from "./extensions.js";
import { db, hash } from "./db.js";
db.exec(
  readFileSync(new URL("rounds.sql", import.meta.url), "utf8")
    .replaceAll("CREATE TABLE ", "CREATE TABLE IF NOT EXISTS ")
    .replaceAll("CREATE UNIQUE INDEX ", "CREATE UNIQUE INDEX IF NOT EXISTS "),
);
import { academics, expire } from "./academics.js";
import { registration, promote } from "./registration.js";
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { all, one, run, check, transaction, token, fee } from "./db.js";
if (existsSync(".env")) process.loadEnvFile();
const hosted = process.env.HOSTED === "1";
function client(req) {
  // The isolated proxy network must overwrite this header.
  return hosted && process.env.TRUST_CADDY === "1"
    ? req.headers["x-campus-ip"] || req.socket.remoteAddress
    : req.socket.remoteAddress;
}
const key = randomBytes(32),
  revoked = new Map(),
  limits = new Map();
const sign = (data) =>
  createHmac("sha256", key).update(data).digest("base64url");
const encode = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
function issue(id) {
  const data =
    encode({ alg: "HS256", typ: "JWT" }) +
    "." +
    encode({
      sub: String(id),
      exp: Math.floor(Date.now() / 1000) + 14400,
      jti: token(),
    });
  return data + "." + sign(data);
}
function current(req) {
  const jwt = req.headers.cookie?.match(/(?:^|; *)sid=([^;]+)/)?.[1];
  if (!jwt || revoked.has(jwt)) return;
  const [a, b, c, ...extra] = jwt.split(".");
  if (extra.length || sign(a + "." + b) !== c) return;
  const payload = JSON.parse(Buffer.from(b, "base64url"));
  if (payload.exp * 1000 > Date.now())
    return one(
      "SELECT id,name,rollNumber,role,semester,department,defaulter FROM users WHERE id=?",
      payload.sub,
    );
}
function limit(id, max) {
  const now = Date.now();
  let item = limits.get(id);
  if (!item || item.until < now)
    limits.set(id, (item = { until: now + 60000, count: 0 }));
  check(++item.count <= max, "Too many requests. Retry in a minute.", 429);
}
setInterval(() => {
  for (const [k, v] of limits) if (v.until < Date.now()) limits.delete(k);
  for (const [k, v] of revoked) if (v < Date.now()) revoked.delete(k);
}, 60000).unref();
async function api(req, res, path, q, u, b) {
  if (path === "/api/health" && req.method === "GET")
    return { ok: !!one("SELECT 1 FROM users LIMIT 1") };
  const route = req.method + " " + path;
  const cookie = (value) =>
    res.setHeader(
      "Set-Cookie",
      "sid=" +
        value +
        "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
        (value ? 14400 : 0) +
        (hosted ? "; Secure" : ""),
    );
  if (route === "POST /api/auth/login") {
    check(
      typeof b.login === "string" &&
        b.login.length <= 100 &&
        typeof b.password === "string" &&
        b.password.length <= 200,
      "Check your credentials.",
    );
    limit(client(req) + ":" + String(b.login).toLowerCase(), 10);
    limit(client(req), 150);
    const user = one(
      "SELECT * FROM users WHERE rollNumber=? OR email=?",
      b.login.trim(),
      b.login.trim(),
    );
    const [salt, digest] = (user?.passwordHash || "none:").split(":");
    const derived = await promisify(scrypt)(
      String(b.password).trim(),
      salt,
      64,
    );
    check(
      user && timingSafeEqual(derived, Buffer.from(digest, "hex")),
      "Incorrect login or password.",
      401,
    );
    cookie(issue(user.id));
    return { role: user.role };
  }
  if (route === "GET /api/fees/verify") {
    limit(client(req) + "verify", 90);
    const row = one(
      "SELECT status,amount,paidAt FROM challans WHERE challanNumber=? AND verificationCode=?",
      q.get("number"),
      q.get("code")?.toUpperCase() || "",
    );
    return row || { status: "invalid" };
  }
  check(u, "Sign in to continue.", 401);
  if (route === "GET /api/sync")
    return {
      id: u.id,
      version:
        one("SELECT total_changes() n").n +
        one("PRAGMA data_version").data_version,
    };
  if (route === "GET /api/auth/me") return u;
  if (route === "POST /api/auth/logout") {
    revoked.set(
      req.headers.cookie.match(/(?:^|; *)sid=([^;]+)/)[1],
      Date.now() + 14400000,
    );
    cookie("");
    return {};
  }
  const admin = path.startsWith("/api/admin/");
  check(u.role === (admin ? "admin" : "student"), "Access denied.", 403);
  if (
    /(draws|pulse|settle|reissue|schedule)$/.test(path) ||
    route === "POST /api/admin/students"
  ) {
    const version = () =>
      one("SELECT total_changes() n").n +
      one("PRAGMA data_version").data_version;
    const base = version(),
      batch = [];
    const result = await extra(route, u, b, q, {
      one,
      all,
      check,
      token,
      hash,
      run: (...a) => batch.push(a),
    });
    if (result !== undefined) {
      if (batch.length)
        transaction(() => {
          check(
            version() === base,
            "Another action changed the data. Please retry.",
            409,
          );
          for (const args of batch) run(...args);
        });
      return result;
    }
  }
  if (route === "GET /api/fees/my-challan") return fee(u);
  if (route === "POST /api/fees/pay")
    return transaction(() => {
      check(
        run(
          "UPDATE challans SET status='paid',paidAt=?,verificationCode=? WHERE student=? AND semester=? AND status='generated'",
          Date.now(),
          token(),
          u.id,
          u.semester,
        ).changes,
        "Already paid or rejected.",
        409,
      );
      run("UPDATE users SET defaulter=0 WHERE id=?", u.id);
      for (const r of all(
        "SELECT course FROM registrations WHERE student=? AND status='waitlisted'",
        u.id,
      ))
        promote(r.course);
      return fee(u);
    });
  if (route === "GET /api/admin/fees") return feesPage(q, one, all);
  if (route === "PATCH /api/admin/fees") {
    check(
      run(
        "UPDATE challans SET status='rejected' WHERE id=? AND status!='rejected'",
        b.id,
      ).changes,
      "Challan unavailable.",
    );
    return {};
  }
  if (path === "/api/registrations") limit("reg:" + u.id, 40);
  const academic = academics(route, u, b, q);
  if (academic !== undefined) return academic;
  const response = registration(route, u, b, q);
  if (response !== undefined) return response;
  check(false, "Route not found.", 404);
}
const assets = {
  "/design.js": "text/javascript",
  "/academic.js": "text/javascript",
  "/studio.js": "text/javascript",
  "/app.js": "text/javascript",
  "/style.css": "text/css",
  "/index.html": "text/html",
};
const cache = new Map(
  Object.keys(assets).map((file) => [
    file,
    readFileSync(new URL("../frontend" + file, import.meta.url)),
  ]),
);
export const server = http.createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  );
  try {
    const { pathname: path, searchParams: q } = new URL(
      req.url,
      "http://localhost",
    );
    const u = current(req);
    if (!path.startsWith("/api/")) {
      if (
        /^\/(admin|student)(\/|$)/.test(path) &&
        path.split("/")[1] !== u?.role
      ) {
        res.writeHead(302, { Location: u ? "/" + u.role : "/" });
        return res.end();
      }
      const file = Object.hasOwn(assets, path) ? path : "/index.html";
      res.setHeader("Content-Type", assets[file] + "; charset=utf-8");
      return res.end(cache.get(file));
    }
    res.setHeader("Content-Type", "application/json");
    let raw = "";
    if (req.method !== "GET") {
      check(
        req.headers["content-type"]?.startsWith("application/json") &&
          (hosted
            ? req.headers.origin === process.env.PUBLIC_ORIGIN
            : !req.headers.origin ||
              new URL(req.headers.origin).host === req.headers.host),
        "Invalid request.",
        403,
      );
      req.setEncoding("utf8");
      for await (const part of req) {
        raw += part;
        check(raw.length < 200000, "Request too large.");
      }
    }
    if (req.method === "GET" && path === "/api/admin/export") {
      check(u && u.role === "admin", "Admin access required.", u ? 403 : 401);
      const report = await csvReport(q, one, all, check);
      if (q.get("preview") === "1")
        return res.end(
          JSON.stringify({ rows: report.rows, name: report.name }),
        );
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="' + report.name + '"',
      );
      return res.end(report.body);
    }
    const data = await api(req, res, path, q, u, JSON.parse(raw || "{}"));
    res.end(JSON.stringify(data));
  } catch (e) {
    if (!e.status) console.error(e.message);
    res.statusCode =
      e.status ||
      (e instanceof SyntaxError || e instanceof TypeError ? 400 : 500);
    res.end(
      JSON.stringify({
        error: e.status
          ? e.message
          : "Unable to process this request. Check your data and retry.",
      }),
    );
  }
});
server.listen(
  Number(process.env.PORT || 8080),
  process.env.HOST || "127.0.0.1",
  () =>
    console.log(
      "CampusFlow",
      hosted
        ? process.env.PUBLIC_ORIGIN
        : "http://127.0.0.1:" + server.address().port,
    ),
);
const sweep = setInterval(() => {
  try {
    expire();
  } catch (e) {
    console.error(e.message);
  }
}, 1000);
sweep.unref();
server.on("close", () => clearInterval(sweep));

for (const event of ["SIGINT", "SIGTERM"])
  process.once(event, () => server.close(() => process.exit(0)));
