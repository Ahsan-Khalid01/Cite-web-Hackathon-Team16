import {
  ask,
  rounds,
  pulse,
  studioAction,
  createForm,
  windowForm,
} from "./studio.js";
import { icon, campus } from "./design.js";
import { academicPage, academicAction } from "./academic.js";
const root = document.querySelector("#root"),
  toast = document.querySelector("#toast");
const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const money = (n) => "PKR " + Number(n).toLocaleString("en-US");
const date = (n) =>
  new Date(n).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Karachi",
  });
const badge = (s) =>
  `<span class="badge ${esc(s)}">${esc(s === "generated" ? "unpaid" : s)}</span>`;
const button = (label, action, id = "", cls = "") =>
  `<button type="button" class="${cls}" data-action="${action}" data-id="${id}">${label}</button>`;
const input = (label, name, value = "", type = "text", more = "") =>
  `<label>${label}<input required name="${name}" type="${type}" value="${esc(value)}" ${more}></label>`;
const select = (label, name, items, active) =>
  `<label>${label}<select name="${name}">${items.map(([v, t]) => `<option value="${esc(v)}" ${v == active ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
const table = (heads, rows) =>
  `<div class="scroll"><table><thead><tr>${heads
    .split("|")
    .map((h) => "<th>" + h + "</th>")
    .join(
      "",
    )}</tr></thead><tbody>${rows.join("") || `<tr><td colspan="10">No records to show.</td></tr>`}</tbody></table></div>`;
const tr = (...cells) =>
  "<tr>" + cells.map((c) => "<td>" + c + "</td>").join("") + "</tr>";
let user, page, timeout;
function tell(message, bad = false) {
  toast.textContent = message;
  toast.className = bad ? "error" : "ok";
  clearTimeout(timeout);
  timeout = setTimeout(() => (toast.className = ""), 4500);
}
async function api(path, method = "GET", data = {}) {
  const r = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw Error("Connection interrupted. Please retry.");
  });
  const result = await r.json().catch(() => {
    throw Error("Service unavailable. Please retry.");
  });
  if (!r.ok) {
    if (r.status === 401 && user) location.href = "/";
    throw Error(result.error);
  }
  if (method === "GET") remember(path, result);
  return result;
}
const logo =
  '<div class="logo"><svg viewBox="0 0 36 36" width="36" height="36"><rect width="36" height="36" rx="11" fill="#6357ed"/><path d="M6 15 18 9l12 6-12 6z M10 19v5l8 4 8-4v-5l-8 4z" fill="white"/></svg>CampusFlow</div>';
const menus = {
  student: {
    home: "Dashboard",
    fees: "Fee & challan",
    courses: "Registration",
    mine: "My courses",
    draws: "Seat draws",
    dates: "My date sheet",
    exams: "Online exams",
    results: "My results",
  },
  admin: {
    home: "Dashboard",
    fees: "Challans",
    courses: "Manage courses",
    reports: "Window & reports",
    draws: "Seat draws",
    pulse: "Live monitor",
    students: "Add student",
    exams: "Exam schedule",
    results: "Publish results",
  },
};
function shell(body) {
  const role = user.role;
  root.innerHTML = `<aside>${logo}<small>${role} portal</small><nav>${Object.entries(
    menus[role],
  )
    .map(
      ([k, v]) =>
        `<a class="${page === k ? "active" : ""}" href="/${role}/${k}">${icon(k)}${v}</a>`,
    )
    .join(
      "",
    )}</nav><div class="sidefoot"><a href="/verify">${icon("verify")}Verify challan</a>${button(icon("logout") + "Sign out", "logout", "", "quiet")}</div></aside><main><header><span>Academic portal &nbsp; / &nbsp; ${menus[role][page]}</span><b class="person"><i>${user.name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join(
      "",
    )}</i>${esc(user.name)}</b></header><div class="heading"><h1>${menus[role][page]}</h1><button class="quiet sync" data-action="reload" type="button" id="sync">Refresh</button></div>${body}</main>`;
}
function publicPage(verify) {
  root.innerHTML = `<div class="public"><div class="welcome">${logo}<h1>One campus.<br>One portal.</h1><p>Fees, registration and exams in one place.</p>${campus}</div><section>${logo}<small>University services</small><h1>${verify ? "Verify challan" : "Welcome back"}</h1><p>${verify ? "Check the number and code printed on your latest challan." : "Sign in to your academic portal."}</p><form id="${verify ? "verify" : "login"}">${verify ? input("Challan number", "number") + input("Verification code", "code") : input("Roll number or email", "login") + input("Password", "password", "", "password")}<button>${verify ? "Verify challan" : "Sign in"}</button></form><div id="result"></div><a href="${verify ? "/" : "/verify"}">${verify ? "Back to portal" : "Verify a challan"}</a></section></div>`;
  if (verify) return;
  const form = $("login"),
    field = form.elements.namedItem("password"),
    name = form.elements.namedItem("login");
  field.autocomplete = "current-password";
  name.autocomplete = "username";
  const reveal = document.createElement("label");
  reveal.className = "reveal";
  reveal.innerHTML = '<input type="checkbox"> Show password';
  reveal.onchange = (e) =>
    (field.type = e.target.checked ? "text" : "password");
  form.querySelector("button").before(reveal);
  const demos = document.createElement("div");
  demos.className = "demo";
  demos.innerHTML =
    '<strong>Demo sign-in</strong><div><button type="button" class="quiet">Paid student</button><button type="button" class="quiet">Unpaid student</button><button type="button" class="quiet">Admin</button></div>';
  form.after(demos);
  demos.querySelectorAll("button").forEach(
    (btn, i) =>
      (btn.onclick = () => {
        if (form.querySelector("button").disabled) return;
        name.value = ["SP26-BCS-001", "SP26-BCS-002", "ADMIN"][i];
        field.value = i === 2 ? "Manage@26" : "Study@26";
        form.requestSubmit(form.querySelector("button"));
      }),
  );
}
function receipt(f) {
  return `<section><div class="row"><h2>Semester ${f.semester} fee</h2>${badge(f.status)}</div><h1>${money(f.amount)}</h1><p>${esc(user.name)} · ${user.rollNumber}</p><hr><p>Challan number &nbsp; <b>${f.challanNumber}</b></p><p>Due date &nbsp; <b>${date(f.dueDate)}</b></p><p>Verification code &nbsp; <code>${f.verificationCode}</code></p>${f.status === "generated" ? button("Pay fee · Simulation", "pay") : f.status === "paid" ? "<p>Paid on " + date(f.paidAt) + "</p>" : "<p>Contact the finance office for review.</p>"} ${button("Print / Save PDF", "print", "", "quiet") + " " + button("Download copy", "downloadCopy", "", "quiet")}</section>`;
}
function pager({ page, total }) {
  const url = (n) => {
    const q = new URLSearchParams(location.search);
    q.set("p", n);
    return "?" + esc(q.toString());
  };
  return (
    '<div class="row pager"><span>' +
    total +
    " records · Page " +
    page +
    " of " +
    Math.max(1, Math.ceil(total / 12)) +
    "</span>" +
    (page > 1 ? '<a href="' + url(page - 1) + '">Previous</a>' : "") +
    (page * 12 < total ? '<a href="' + url(page + 1) + '">Next</a>' : "") +
    "</div>"
  );
}
async function render() {
  if (location.pathname === "/verify") return publicPage(true);
  if (location.pathname === "/") {
    if ((await fetch("/api/auth/me")).ok) {
      location.href = "/" + (await api("auth/me")).role;
      return;
    }
    return publicPage(false);
  }
  user = await api("auth/me");
  page = location.pathname.split("/")[2] || "home";
  if (!Object.hasOwn(menus[user.role], page)) page = "home";
  if (page === "draws") return rounds(user.role === "admin");
  if (page === "pulse") return pulse();
  if (page === "students") return shell(createForm());
  if (["dates", "exams", "results"].includes(page))
    return academicPage(page, user.role === "admin");
  if (user.role === "student") return student();
  if (page !== "fees") return admin();
  const status = query.get("status") || "",
    term = query.get("search") || "";
  const fees = await api(
    "admin/fees?" +
      new URLSearchParams({ status, search: term, p: query.get("p") || "1" }),
  );
  shell(
    `<section><form id="filter" class="inline"><label class="feeFind">Student or challan<input type="search" name="search" maxlength="150" placeholder="Name, roll number or challan number" value="${esc(term)}"></label>${select(
      "Payment status",
      "status",
      [
        ["", "All"],
        ["generated", "Unpaid"],
        ["paid", "Paid"],
        ["rejected", "Rejected"],
      ],
      status,
    )}<button>Search</button><a href="/admin/fees">Clear</a>${button("Export CSV", "feeCSV", "", "quiet")}</form><p>${fees.total} matching challan${fees.total === 1 ? "" : "s"} · Newest first</p>${table(
      "Student|Challan|Amount|Status|Action",
      fees.rows.map((f) =>
        tr(
          esc(f.name) + "<br>" + f.rollNumber,
          f.challanNumber,
          money(f.amount),
          badge(f.status),
          f.status !== "rejected"
            ? button("Reject", "reject", f.id, "danger")
            : button("Reopen", "reissue", f.id, "quiet"),
        ),
      ),
    )}${pager(fees)}</section>`,
  );
}
async function act(action, id, b) {
  if (action === "reload") {
    if (
      document.querySelector("form[data-dirty]") &&
      !(await ask("Discard unsaved edits and refresh?"))
    )
      return;
    if ($("paper")) return tell("Your countdown is already live.");
    await render();
    tell("Latest records loaded.");
    return;
  }
  if (["csv", "resultCSV", "feeCSV"].includes(action))
    return reportDialog(action);
  await studioAction(action, id, b);
  await academicAction(action, id, b);

  if (action === "edit") return editCourse(id);
  if (action === "course") return change("admin/courses", b, "Course saved.");
  if (action === "window")
    return change(
      "admin/window",
      { open: id === "1" },
      "Registration window updated.",
      "PATCH",
    );
  if (action === "drop" && (await ask("Remove this course from your list?")))
    return change("registrations", { id }, "Course removed.", "DELETE");
  if (action === "register" || action === "wait")
    return change(
      "registrations",
      { course: id, wait: action === "wait" },
      action === "wait" ? "Added to waitlist." : "Registration confirmed.",
    );
  if (action === "login") {
    const { role } = await api("auth/login", "POST", {
      login: b.login.trim(),
      password: b.password.trim(),
    });
    const me = await fetch("/api/auth/me", { cache: "no-store" });
    if (!me.ok)
      throw Error(
        "Session blocked. Open the portal in a separate browser tab.",
      );
    location.href = "/" + role;
  }
  if (action === "logout") {
    await api("auth/logout", "POST");
    location.href = "/";
  }
  if (action === "verify") {
    b.number = b.number.trim();
    b.code = b.code.trim();
    $("result").textContent = "Checking…";
    const f = await api("fees/verify?" + new URLSearchParams(b));
    $("result").innerHTML =
      "<h2>" +
      (f.status === "invalid"
        ? "Invalid details"
        : "Verified record · " + money(f.amount)) +
      "</h2>" +
      badge(f.status);
  }
  if (
    action === "pay" &&
    (await ask(
      "Confirm simulated payment of " +
        document.querySelector("main section h1").innerText +
        "? No real money will be charged.",
      undefined,
      "Pay now",
    ))
  ) {
    await api("fees/pay", "POST");
    await render();
    tell("Payment recorded. Your verification code has changed.");
  }
  if (action === "print") {
    window.print();
    tell("If printing is blocked, open this page in a separate tab.");
  }
  if (action === "downloadCopy") {
    const area = document.querySelector("main section").cloneNode(true);
    area.querySelectorAll("button,input,form,a").forEach((el) => el.remove());
    const html =
      '<!doctype html><meta charset="UTF-8"><title>CampusFlow</title><style>body{font:16px system-ui;max-width:900px;margin:40px auto;padding:18px}table{border-collapse:collapse;width:100%}th,td{padding:10px;text-align:left;border:1px solid #ccc}code{overflow-wrap:anywhere}</style><h1>CampusFlow · ' +
      esc(menus[user.role][page]) +
      "</h1><p>" +
      esc(user.name) +
      " · " +
      esc(user.rollNumber) +
      "</p>" +
      area.innerHTML;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    a.download = user.rollNumber + "-" + page + ".html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  if (action === "filter") location.search = new URLSearchParams(b);
  if (
    action === "reject" &&
    (await ask("Reject this challan and block new registrations and exams?"))
  ) {
    await api("admin/fees", "PATCH", { id });
    await render();
    tell("Challan rejected.");
  }
}
async function handle(el, action, id, b = {}) {
  if (el.disabled) return;
  toast.className = "";
  toast.textContent = "";
  el.disabled = true;
  document.body.classList.add("pending");
  el.setAttribute("aria-busy", "true");
  try {
    await act(action, id, b);
  } catch (e) {
    tell(e.message, true);
  } finally {
    document.body.classList.remove("pending");
    el.disabled = false;
    el.removeAttribute("aria-busy");
  }
}
document.addEventListener("submit", (e) => {
  e.preventDefault();
  handle(
    e.submitter || e.target,
    e.target.getAttribute("id"),
    "",
    Object.fromEntries(new FormData(e.target)),
  );
});
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (el) handle(el, el.dataset.action, el.dataset.id);
});
const query = new URLSearchParams(location.search);
const link = (path, label) =>
  `<a class="link" href="/${user.role}/${path}">${label}</a>`;
const metrics = (items) =>
  '<div class="metrics">' +
  items
    .map(
      ([label, value]) =>
        `<section><div>${label}</div><strong>${value}</strong></section>`,
    )
    .join("") +
  "</div>";
const isOpen = (w) =>
  w.isOpen && w.startTime <= Date.now() && Date.now() < w.endTime;
const windowBadge = (w) => (isOpen(w) ? badge("open") : badge("closed"));
const coursesSelect = (courses, id) =>
  select(
    "Course",
    "course",
    courses.map((c) => [c.id, c.code + " · " + c.title]),
    id,
  );
let catalogue = [];
function exportData(data) {
  const csv = data
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            (/^[=+@\s-]/.test(v) ? "'" : "") +
            String(v).replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = page + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function courseRows(courses) {
  return table(
    "Course|Credits|Seats left|Waitlist|Status|",
    courses.map((c) =>
      tr(
        `<b>${esc(c.title)}</b><br>${c.code}`,
        c.creditHours,
        c.totalSeats - c.enrolledCount + " / " + c.totalSeats,
        c.position ? "Your place " + c.position + " / " + c.waiting : c.waiting,
        c.draw
          ? badge("draw")
          : c.status
            ? badge(c.status)
            : c.totalSeats === c.enrolledCount
              ? badge("full")
              : badge("open"),
        c.draw
          ? link("draws", "View draw")
          : c.status
            ? button(
                c.status === "waitlisted" ? "Leave queue" : "Drop",
                "drop",
                c.registration,
                "danger",
              )
            : c.totalSeats === c.enrolledCount
              ? button("Join waitlist", "wait", c.id, "quiet")
              : button("Register", "register", c.id),
      ),
    ),
  );
}
async function student() {
  const f = await api("fees/my-challan");
  if (page === "fees")
    return shell(
      '<div class="split">' +
        receipt(f) +
        '<section><h2>Challan verification</h2><p>Use the challan number and current code to check the payment record. The code changes when you pay.</p><a href="/verify">Verify challan</a></section></div>',
    );
  const { courses, credits, window: w, notes } = await api("courses");
  const mine = courses.filter((c) => c.status);
  const alert =
    f.status !== "paid"
      ? `<p class="notice">${user.defaulter ? "Fee defaulter · " : ""}Exam entry blocked: fee unpaid. ${link("fees", "Review challan")}</p>`
      : "";
  if (page === "home") {
    const [sheet, grades] = await Promise.all([
      api("exams/datesheet/my"),
      api("results/my"),
    ]);
    const upcoming = sheet.list.find(
      (e) =>
        e.closesAt > sheet.now &&
        (!e.status || e.status === "in progress") &&
        !e.isResultPublished,
    );
    const prioritise =
      f.status !== "paid"
        ? [
            "Review your semester fee",
            "fees",
            "Payment is required before a new registration.",
          ]
        : upcoming?.totalMarks && upcoming.opensAt <= sheet.now
          ? [
              upcoming.status ? "Resume your exam" : "Exam open now",
              "exams",
              upcoming.title,
            ]
          : credits >= 18
            ? [
                "Credit limit reached",
                "mine",
                "Drop a course before adding another.",
              ]
            : [
                "Plan your semester",
                "courses",
                18 - credits + " credits remaining",
              ];
    const summary = `<section class="row next"><div><b>${prioritise[0]}</b><br>${esc(prioritise[2])}</div>${link(prioritise[1], "Open")}<div>CGPA <b>${grades.cgpa}</b><br>${link("results", "Transcript")}</div><div>${courses.filter((c) => c.draw).length} active draws<br>${link("draws", "Seat draws")}</div></section>`;
    return shell(
      `<section class="hero">${campus}<small>Semester ${user.semester} &nbsp; / &nbsp; Computer Science</small><h1>Welcome, ${esc(user.name.split(" ")[0])}</h1><p>${isOpen(w) ? "Course registration is open until " + date(w.endTime) + "." : "Course registration is currently closed."}</p>${link("courses", "Browse courses")}</section>${alert}${summary}${metrics(
        [
          ["Semester fee", money(f.amount)],
          ["Payment status", badge(f.status)],
          ["Credit hours", credits + " / 18"],
          ["Waitlisted", mine.filter((c) => c.status === "waitlisted").length],
        ],
      )}<div class="split"><section><div class="row"><h2>My courses</h2>${link("mine", "Manage")}</div>${table(
        "Course|Credits|Status",
        mine.map((c) =>
          tr(
            esc(c.title),
            c.creditHours,
            badge(c.status) + (c.position ? " #" + c.position : ""),
          ),
        ),
      )}</section><section><h2>Updates</h2>${notes.map((n) => `<p>${esc(n.message)}<br><em>${date(n.createdAt)}</em></p>`).join("")}<p>Registration ${windowBadge(w)}</p><p>Challan ${f.challanNumber}<br>Due ${date(f.dueDate)}</p>${link("fees", "View fee details")}</section></div>`,
    );
  }
  shell(
    alert +
      `<section><div class="row"><h2>${user.rollNumber} · Semester ${user.semester}</h2>${windowBadge(w)}<b>${credits} / 18 credits</b>${page === "mine" ? button("Print slip", "print", "", "quiet") + " " + button("Download copy", "downloadCopy", "", "quiet") : input("Find a course", "search", "", "search", 'id="search" placeholder="Code or title"')}</div><div id="rows">${courseRows(page === "mine" ? mine : courses)}</div></section>`,
  );
  if ($("search"))
    $("search").oninput = (e) =>
      ($("rows").innerHTML = courseRows(
        courses.filter((c) =>
          (c.title + " " + c.code)
            .toLowerCase()
            .includes(e.target.value.toLowerCase()),
        ),
      ));
}
function editCourse(id) {
  const c = catalogue.find((c) => c.id == id) || {};
  $("editor").innerHTML =
    `<form class="inline" id="course"><input type="hidden" name="id" value="${c.id || ""}">${input("Code", "code", c.code)}${input("Course name", "title", c.title)}${input("Credits", "creditHours", c.creditHours || 3, "number", 'min="1" max="6"')}${input("Total seats", "totalSeats", c.totalSeats || 30, "number", 'min="1"')}<button>${id ? "Save changes" : "Add course"}</button>${id ? button("Cancel", "edit", "", "quiet") : ""}</form>`;
  $("editor").scrollIntoView({ block: "center" });
}
async function admin() {
  const s = await api("admin/stats");
  if (page === "home") {
    const term = query.get("search") || "";
    const people = await api(
      "admin/students?search=" +
        encodeURIComponent(term) +
        "&p=" +
        (Number(query.get("p")) || 1),
    );
    return shell(
      metrics([
        ["Students", s.total],
        ["Paid / unpaid", s.paid + " / " + s.unpaid],
        ["Registered today", s.today],
        ["80% full or more", s.near],
      ]) +
        `<section class="row"><b>Semester ${s.window.semester} registration &nbsp; ${windowBadge(s.window)}</b>${link("reports", "Window & reports")}</section><section><div class="row"><h2>Student directory</h2>${link("students", "Create student")}${link("pulse", "Live seat demand")}</div><form id="filter" class="inline">${input("Name or roll number", "search", term)}<button>Search</button><a href="/admin">Clear</a></form>${table(
          "Name|Roll number|Fee|Flag",
          people.rows.map((p) =>
            tr(
              esc(p.name),
              p.rollNumber,
              badge(p.status),
              p.defaulter ? "Defaulter" : "—",
            ),
          ),
        )}${pager(people)}</section>`,
    );
  }
  catalogue = await api("admin/courses");
  if (page === "courses") {
    catalogue = catalogue.filter((c) => c.semester === user.semester);
    shell(
      `<section><h2>${esc(user.department)} · Semester ${user.semester}</h2><div id="editor"></div>${table(
        "Code|Title|Credits|Enrolled|Capacity|",
        catalogue.map((c) =>
          tr(
            c.code,
            esc(c.title),
            c.creditHours,
            c.enrolledCount,
            c.totalSeats,
            button("Edit", "edit", c.id, "quiet"),
          ),
        ),
      )}</section>`,
    );
    return editCourse("");
  }
  const id = Number(query.get("course")) || 1;
  const rows = await api("admin/roster?course=" + id);
  shell(
    `<section class="row"><div>Semester ${s.window.semester} &nbsp; ${windowBadge(s.window)}<br>${isOpen(s.window) ? "Until " + date(s.window.endTime) : "New registrations and drops blocked"}</div>${button(isOpen(s.window) ? "Close window" : "Open for 30 days", "window", isOpen(s.window) ? 0 : 1)}</section>${windowForm(s.window)}<section><form id="filter" class="inline">${coursesSelect(catalogue, id)}<button>View roster</button>${button("Export CSV", "csv", "", "quiet")}</form>${table(
      "Student|Roll number|Status|Date",
      rows.map((r) =>
        tr(esc(r.name), r.rollNumber, badge(r.status), date(r.createdAt)),
      ),
    )}</section>`,
  );
}
async function change(path, body, message, method = "POST") {
  await api(path, method, body);
  await render();
  tell(message);
}

let revision = null;
const observed = new Map();
function remember(path, v) {
  if (
    !user ||
    path === "sync" ||
    path.startsWith("auth/") ||
    path.includes("verify")
  )
    return;
  observed.set(path, signature(v));
}
function signature(data) {
  const copy = { ...data };
  delete copy.now;
  return JSON.stringify(copy);
}
let busy = false;
async function sync() {
  if (
    busy ||
    !user ||
    document.hidden ||
    document.querySelector("dialog,#paper,.pending") ||
    !$("sync")
  )
    return;
  const paths = [...observed.keys()];
  if (!paths.length) return;
  busy = true;
  try {
    const focus = document.activeElement;
    if (focus?.matches("input,select,textarea")) return;
    const auto =
      page === "pulse" ||
      page === "draws" ||
      (user.role === "student" &&
        [
          "home",
          "fees",
          "courses",
          "mine",
          "exams",
          "dates",
          "results",
        ].includes(page)) ||
      (user.role === "admin" &&
        ["home", "fees", "reports", "results", "courses", "exams"].includes(
          page,
        ));
    if (!auto) return;
    const state = await api("sync");
    if (state.id !== user.id) {
      location.href = "/";
      return;
    }
    const due = [...observed.values()].some((value) => {
      const data = JSON.parse(value);
      const crosses = (v) => v > lastSync && v <= Date.now();
      return (
        crosses(data.window?.startTime) ||
        crosses(data.window?.endTime) ||
        data.list?.some?.(
          (e) =>
            crosses(e.opensAt) || crosses(e.closesAt) || crosses(e.deadline),
        )
      );
    });
    if (revision === state.version && !due) {
      $("sync").textContent =
        "Synced " + new Date().toLocaleTimeString("en-GB") + " · Refresh";
      return;
    }
    const relevant = paths.filter(
      (p) => p !== "admin/courses" || ["courses", "draws"].includes(page),
    );
    let changed = false;
    for (const path of relevant) {
      const resp = await fetch("/api/" + path, {
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      });
      if (resp.status === 401 || resp.status === 403) {
        location.href = "/";
        return;
      }
      if (!resp.ok) throw Error("Offline");
      const data = await resp.json();
      if (signature(data) !== observed.get(path)) changed = true;
      if (
        path === "exams/datesheet/my" &&
        data.list.some(
          (x) =>
            (x.opensAt <= data.now && x.opensAt > lastSync) ||
            (x.closesAt <= data.now && x.closesAt > lastSync),
        )
      )
        changed = true;
      if (
        data.window &&
        [data.window.startTime, data.window.endTime].some(
          (t) => t > lastSync && t <= Date.now(),
        )
      )
        changed = true;
    }
    if (
      document.querySelector("dialog,#paper,.pending") ||
      document.activeElement?.matches("input,select,textarea")
    )
      return;
    if (changed) {
      if (
        document.querySelector(
          'form[data-dirty],#editor input[name=id]:not([value=""]),#examEditor input[name=id]:not([value=""])',
        ) ||
        $("search")?.value ||
        document.querySelector("details[open]")
      ) {
        $("sync").textContent = "New data · Refresh";
        return;
      }
      await render();
    }
    revision = state.version;
    lastSync = Date.now();
    if ($("sync"))
      $("sync").textContent =
        "Synced " + new Date().toLocaleTimeString("en-GB") + " · Refresh";
  } catch {
    if ($("sync")) $("sync").textContent = "Sync failed · Retry";
  } finally {
    busy = false;
  }
}
let lastSync = Date.now();
document.addEventListener("input", (e) => {
  if (e.target.form) e.target.form.dataset.dirty = "1";
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) sync();
});
setInterval(sync, 6500);
render().catch(
  (e) =>
    (root.innerHTML =
      "<section>" + esc(e.message) + ' · <a href="">Retry</a></section>'),
);
export {
  api,
  esc,
  button,
  input,
  select,
  table,
  tr,
  badge,
  shell,
  metrics,
  query,
  change,
  tell,
  coursesSelect,
  exportData,
  $,
  date,
};

async function reportDialog(action) {
  const form = $("filter");
  const params = new URLSearchParams(new FormData(form));
  params.set(
    "type",
    { csv: "roster", resultCSV: "results", feeCSV: "fees" }[action],
  );
  const url = "/api/admin/export?" + params;
  const response = await fetch(url + "&preview=1", {
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok)
    throw Error("Unable to load report. Refresh and try again.");
  const { name, rows } = await response.json();
  const d = document.createElement("dialog");
  d.className = "reportDialog";
  d.innerHTML =
    `<div class="row"><h2>${esc(name)}</h2><button type="button" class="quiet">Close</button></div><p>${rows.length - 1} matching records${action === "feeCSV" ? " across all pages" : ""}</p>` +
    (rows.length === 1
      ? "<p>No records for this selection. Try another course or filter.</p>"
      : `<div class="inline"><a class="csvLink" download="${esc(name)}" href="${esc(url)}">Download CSV</a><button type="button" class="quiet">Copy for Excel</button></div><p role="status">If the download is blocked, copy the rows and paste into Excel at A1.</p><textarea rows="7" aria-label="Report for Excel" readonly></textarea>`);
  document.body.append(d);
  d.querySelector("button").onclick = () => d.close();
  d.onclose = () => d.remove();
  d.showModal();
  if (rows.length === 1) return;
  const area = d.querySelector("textarea"),
    status = d.querySelector("[role=status]");
  area.value = rows
    .map((row) =>
      row
        .map(
          (v) =>
            (/^[=+@\s-]/.test(v) ? "'" : "") +
            String(v).replace(/[\t\r\n]+/g, " "),
        )
        .join("\t"),
    )
    .join("\r\n");
  d.querySelectorAll("button")[1].onclick = async () => {
    area.focus();
    area.select();
    try {
      await navigator.clipboard.writeText(area.value);
      status.textContent = "Copied. Paste into Excel at A1.";
    } catch {
      area.focus();
      area.select();
      status.textContent =
        "Rows selected. Press Ctrl+C, then paste into Excel at A1.";
    }
  };
}
