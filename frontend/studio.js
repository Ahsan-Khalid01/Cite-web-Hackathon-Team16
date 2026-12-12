import {
  api,
  esc,
  input,
  button,
  select,
  table,
  tr,
  badge,
  shell,
  metrics,
  change,
  tell,
  $,
  coursesSelect,
  exportData,
} from "./app.js";
const pkt = (v) =>
  new Date(v).toLocaleString("en-GB", {
    timeZone: "Asia/Karachi",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
const when = (v) => new Date(v + 18000000).toISOString().slice(0, 16);
const money = (v) => "PKR " + Number(v).toLocaleString("en-US");
export function ask(message, value, yes = "Confirm") {
  return new Promise((resolve) => {
    const d = document.createElement("dialog");
    d.innerHTML = `<h2>${esc(message)}</h2>${value === undefined ? "" : input("Marks", "marks", value, "number", 'min="0" step="0.01"')}<div class="inline"><button class="quiet" type="button">Cancel</button><button type="button">${yes}</button></div>`;
    document.body.append(d);
    const [cancel, accept] = d.querySelectorAll("button");
    cancel.onclick = () => d.close();
    accept.onclick = () => {
      if (
        d.querySelector("input") &&
        !d.querySelector("input").reportValidity()
      )
        return;
      d.close("yes");
    };
    d.onclose = () => {
      resolve(
        d.returnValue === "yes"
          ? value === undefined
            ? true
            : d.querySelector("input").value
          : null,
      );
      d.remove();
    };
    d.showModal();
  });
}
export const createForm = () =>
  `<section><h2>Issue a student account and fee challan</h2><p>Use fictional details. The student can sign in immediately with the roll number and password you set.</p><form id="newStudent"><div class="fields">${input("Full name", "name")}${input("Roll number", "roll", "", "text", 'placeholder="SP26-BCS-101"')}${input("Password · 8 characters minimum", "password", "", "password", 'minlength="8" autocomplete="new-password"')}${input("Fee in PKR", "amount", "", "number", 'min="1"')}${input("Due date", "due", when(Date.now() + 864000000).slice(0, 10), "date")}</div><div><button>Create account & challan</button></div></form><div id="issued" role="status"></div></section>`;
export const windowForm = (w) =>
  `<section><h2>Schedule registration · PKT</h2><form class="inline" id="period">${input("Opening", "start", when(w.startTime), "datetime-local")}${input("Closing", "end", when(w.endTime), "datetime-local")}<button>Apply schedule</button></form></section>`;
export async function pulse() {
  const { courses, fees, activity, now } = await api("admin/pulse");
  const sum = (k) => courses.reduce((n, c) => n + c[k], 0);
  const bad = courses.filter(
    (c) => c.actual !== c.enrolledCount || c.actual > c.totalSeats,
  );
  shell(
    metrics([
      ["Fees received", money(fees.received)],
      ["Outstanding", money(fees.pending)],
      ["Seats filled", sum("actual") + " / " + sum("totalSeats")],
      ["Waiting", sum("waiting")],
    ]) +
      `<section class="row"><div><b>${bad.length ? "Review " + bad.map((c) => esc(c.code)).join(", ") : "Seat counts match the registration records"}</b><br>${courses.length} courses checked · ${pkt(now)} PKT</div>${button("Check again", "reload", "", "quiet")}</section><div class="split"><section><h2>Seat demand</h2><p>Select a course to see its roster.</p>${courses.map((c) => `<a class="demand" href="/admin/reports?course=${c.id}"><span>${esc(c.title)} <em>${c.code}</em></span><span>${c.actual}/${c.totalSeats} · ${c.waiting} waiting</span><progress max="${c.totalSeats}" value="${c.actual}"></progress></a>`).join("")}</section><section><h2>Recent activity</h2>${activity.map((r) => `<p class="entry">${esc(r.summary)}<br><em>${pkt(r.stamp)} PKT</em></p>`).join("")}</section></div>`,
  );
}
let draws,
  proofs,
  offset = 0;
const sha = async (text) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
function tick() {
  for (const el of document.querySelectorAll("[data-end]")) {
    const t = Math.ceil((+el.dataset.end - Date.now() - offset) / 1000);
    el.textContent =
      t > 0
        ? Math.floor(t / 60) + "m " + (t % 60) + "s left"
        : "Entries closed";
    const action = el
      .closest("section")
      .querySelector('[data-action="settle"],[data-action="apply"]');
    if (action && !action.hasAttribute("aria-busy"))
      action.disabled = action.dataset.action === "settle" ? t > 0 : t <= 0;
  }
}
setInterval(tick, 500);
export async function rounds(admin) {
  const data = await api(admin ? "admin/draws" : "draws");
  draws = data.list;
  proofs = data.proofs;
  offset = data.now - Date.now();
  let form = "";
  if (admin) {
    const free = (await api("admin/courses")).filter(
      (c) =>
        !c.enrolledCount &&
        c.semester === 4 &&
        !draws.some((d) => !d.settled && d.course === c.id),
    );
    form = `<section><h2>Open a timed draw</h2>${free.length ? `<form class="inline" id="openDraw">${coursesSelect(free)}${input("Entry period in seconds", "seconds", 120, "number", 'min="30" max="604800"')}<button>Open draw</button></form>` : '<a href="/admin/courses">Add an empty course to begin</a>'}</section>`;
  }
  shell(
    `<section class="drawIntro"><h2>Every on-time entry gets the same chance</h2><p>The server commits to a secret before applications open. After the deadline, it reveals the secret and ranks anonymous tickets by SHA-256. Eligible students fill seats in rank order. The rest join the queue.</p></section>` +
      form +
      (draws
        .map((d) => {
          const results = proofs.filter((p) => p.draw === d.id),
            own = results.find((p) => p.ticket === d.mine);
          return `<section class="draw"><div class="row"><h2>${esc(d.title)} · ${d.code}</h2>${d.settled ? badge("published") : `<b data-end="${d.deadline}"></b>`}</div>
 <div class="row"><b>${d.entries} entries · ${d.capacity} seats</b><span>Deadline ${pkt(d.deadline)} PKT</span></div>
 ${d.mine ? `<p>Your ticket <code>${d.mine}</code> ${own ? badge(own.outcome) : badge("entered")}</p>` : ""}
 ${d.settled ? button("Verify ranking", "proof", d.id) + " " + button("Download evidence", "evidence", d.id, "quiet") : admin ? button("Allocate seats", "settle", d.id) : d.mine ? "" : button("Enter draw", "apply", d.id)}
 <div id="verify${d.id}" aria-live="polite"></div>
 <details><summary>View commitment and audit details</summary><p>Commitment<br><code>${d.commitment}</code></p>${
   d.reveal
     ? `<p>Revealed secret<br><code>${d.reveal}</code></p>${table(
         "Rank|Anonymous ticket|Decision",
         results.map((p) => tr(p.rank, p.ticket, badge(p.outcome))),
       )}`
     : ""
 }</details></section>`;
        })
        .join("") ||
        "<section>No draws have been opened yet. Standard registration remains available.</section>"),
  );
  tick();
}
export async function studioAction(action, id, b) {
  if (action === "newStudent") {
    const result = await api("admin/students", "POST", b);
    $("newStudent").reset();
    $("issued").innerHTML =
      `<div class="notice"><b>${esc(result.roll)} created · ${result.number}</b><br><a href="/admin/fees?status=generated">View unpaid challans</a></div>`;
    tell("Student and challan saved.");
  }
  if (action === "period")
    return change("admin/schedule", b, "Registration period saved.");
  if (
    action === "reissue" &&
    (await ask("Reopen this challan with a new verification code?"))
  )
    return change("admin/reissue", { id }, "Challan reopened.");
  if (
    action === "openDraw" &&
    (await ask(
      "Reserve this course for the draw until allocation?",
      undefined,
      "Open draw",
    ))
  )
    return change("admin/draws", b, "Draw opened.");
  if (action === "apply")
    return change("draws", { id }, "Your ticket is saved.");
  if (
    action === "settle" &&
    (await ask("Allocate seats and publish the draw?"))
  )
    return change(
      "admin/settle",
      { id },
      "Seats allocated and students notified.",
    );
  if (action === "proof" || action === "evidence") {
    const d = draws.find((x) => x.id == id),
      entries = proofs.filter((p) => p.draw == id);
    const scored = await Promise.all(
      entries.map(async (p) => ({
        ...p,
        score: await sha(d.reveal + ":" + p.ticket),
      })),
    );
    scored.sort((a, b) => a.score.localeCompare(b.score));
    if (action === "evidence")
      return exportData([
        [
          "Course",
          "Commitment",
          "Secret",
          "Rank",
          "Ticket",
          "SHA-256",
          "Outcome",
        ],
        ...scored.map((p) => [
          d.code,
          d.commitment,
          d.reveal,
          p.rank,
          p.ticket,
          p.score,
          p.outcome,
        ]),
      ]);
    const valid =
      (await sha(d.reveal)) === d.commitment &&
      entries.length === d.entries &&
      scored.every((p, i) => p.rank === i + 1);
    $("verify" + id).innerHTML =
      `<p class="notice">${valid ? "Verified · Commitment and all " + entries.length + " ticket ranks match." : "Mismatch detected. Review the evidence."}</p>`;
  }
}
