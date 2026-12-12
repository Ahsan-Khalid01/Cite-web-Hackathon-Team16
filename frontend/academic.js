import { ask } from "./studio.js";
import {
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
  $,
  date,
} from "./app.js";
let exams = [],
  timer,
  queue = Promise.resolve(),
  failures = new Set(),
  rows = [];
const local = (n) => new Date(n + 18000000).toISOString().slice(0, 16);
const when = (e) => date(e.opensAt) + " · " + e.startTime;
const schedule = (list, admin = false) =>
  table(
    "Course & exam|Start · PKT|Duration|Room|Status|",
    list.map((e) =>
      tr(
        `<b>${esc(e.title)}</b><br>${e.code} · ${esc(e.courseName)}`,
        when(e),
        e.durationMinutes + " min",
        esc(e.room),
        badge(
          e.revised
            ? "revised"
            : admin && !e.isDateSheetPublished
              ? "draft"
              : "published",
        ),
        admin
          ? button("Edit", "editExam", e.id, "quiet")
          : e.totalMarks
            ? "Online"
            : "In person",
      ),
    ),
  );
export async function academicPage(page, admin) {
  if (!admin) {
    if (page === "results") {
      const { semesters, levels, cgpa } = await api("results/my");
      return shell(
        metrics([
          ["Cumulative GPA", cgpa],
          ["Semester GPA", semesters.at(-1)?.gpa || "—"],
          ["Semesters", semesters.length],
          ["Published exams", semesters.flatMap((s) => s.items).length],
        ]) +
          (semesters
            .map(
              (s) =>
                `<section><h2>Semester ${s.semester} · GPA ${s.gpa} · Running CGPA ${s.cgpa}</h2>${table(
                  "Course|Exam|Credits|Marks|Percent|Grade",
                  s.items.map((r) =>
                    tr(
                      esc(r.title),
                      esc(r.examTitle),
                      r.creditHours,
                      r.marks + " / " + r.totalMarks,
                      ((100 * r.marks) / r.totalMarks).toFixed(1) + "%",
                      badge(r.grade),
                    ),
                  ),
                )}</section>`,
            )
            .join("") || "<section>No results published yet.</section>") +
          `<section><h2>Grading scale</h2><p>${levels.map(([n, g, p]) => n + "%+ " + g + " (" + p + ")").join(" · ")}</p>Marks are pooled by course. Each course counts once, weighted by credit hours.</section>`,
      );
    }
    const { list, blocked, now } = await api("exams/datesheet/my");
    const notice = blocked
      ? '<p class="notice">Exam entry blocked: fee unpaid</p>'
      : "";
    if (page === "dates")
      return shell(
        notice +
          `<section><div class="row"><h2>Published schedule · Pakistan time</h2>${button("Print date sheet", "print", "", "quiet") + " " + button("Download copy", "downloadCopy", "", "quiet")}</div>${schedule(list)}</section>`,
      );
    const online = list.filter((e) => e.totalMarks);
    return shell(
      notice +
        (online
          .map(
            (e) =>
              `<section><h2>${esc(e.title)}</h2><p>${when(e)} – ${local(e.closesAt).replace("T", " ")} PKT</p><p>${e.durationMinutes} minutes · ${e.totalMarks} marks · One attempt</p>${!blocked && now >= e.opensAt && now < e.closesAt && !e.isResultPublished && (!e.status || e.status === "in progress") ? button(e.status ? "Resume exam" : "Take exam", "start", e.id) : badge(e.status || (blocked ? "blocked" : now < e.opensAt ? "upcoming" : "closed"))}</section>`,
          )
          .join("") || "<section>No online exams scheduled.</section>"),
    );
  }
  const courses = await api("admin/courses");
  exams = await api("admin/exams");
  if (page === "exams") {
    shell(
      `<section><div class="row"><h2>Exam schedule · PKT</h2>${button("New exam", "editExam", "", "quiet")}${button("Publish date sheet", "publishDates")}</div>${schedule(exams, true)}</section><section id="examEditor"></section>`,
    );
    editor(courses);
    return;
  }
  const id = Number(query.get("course")) || 1;
  rows = await api("admin/results?course=" + id);
  const scores = rows.map((r) => (100 * r.marks) / r.totalMarks);
  const fmt = (n) => (scores.length ? n.toFixed(1) + "%" : "—");
  shell(
    `<section><form id="filter" class="inline">${coursesSelect(courses, id)}<button>View results</button>${button("Export CSV", "resultCSV", "", "quiet")}</form>${exams
      .filter((e) => e.course === id && e.totalMarks)
      .map(
        (e) =>
          `<div class="row"><b>${esc(e.title)}</b>${e.isResultPublished ? badge("published") : button("Publish results", "publishResults", e.id)}</div>`,
      )
      .join("")}</section>` +
      metrics([
        ["Graded attempts", scores.length],
        ["Average", fmt(scores.reduce((a, b) => a + b, 0) / scores.length)],
        ["Highest", fmt(Math.max(...scores))],
        ["Lowest", fmt(Math.min(...scores))],
      ]) +
      `<section>${table(
        "Student|Exam|Attempt|Marks|Grade|",
        rows.map((r) =>
          tr(
            esc(r.name) + "<br>" + r.rollNumber,
            esc(r.title),
            badge(r.status),
            r.marks + " / " + r.totalMarks,
            r.grade,
            button("Correct", "correct", r.id, "quiet"),
          ),
        ),
      )}</section>`,
  );
}
function editor(courses, id) {
  const e = exams.find((e) => e.id == id) || {};
  const t = local(Date.now() + 3600000);
  $("examEditor").innerHTML =
    `<h2>${id ? "Edit exam" : "New exam"}</h2><form id="saveExam"><input type="hidden" name="id" value="${id || ""}"><div class="fields">${coursesSelect(id ? courses.filter((c) => c.id === e.course) : courses, e.course)}${input("Exam title", "title", e.title)}${select(
      "Exam type",
      "type",
      [
        ["midterm", "Midterm"],
        ["final", "Final"],
      ],
      e.type,
    )}${input("Room", "room", e.room)}${input("Date", "date", e.date || t.slice(0, 10), "date")}${input("Starts / opens (PKT)", "startTime", e.startTime || t.slice(11), "time")}${input("Duration (minutes)", "durationMinutes", e.durationMinutes || 30, "number", 'min="1" max="300"')}<label>Closes (PKT, optional)<input type="datetime-local" name="close" value="${e.totalMarks ? local(e.closesAt) : ""}"></label></div><details><summary>Online MCQs · ${e.totalMarks ? "Leave blank to keep existing questions" : "Optional for in-person exams"}</summary><p>Enter at least 10 rows. Use a vertical bar between fields. Each row needs a question, four options, correct letter and marks.</p><div class="inline">${button("Build a question", "buildQuestion", "", "quiet")}<b id="qCount">0 questions</b></div><div id="qBuilder"></div><textarea name="raw" rows="10" placeholder="Which is FIFO? | Stack | Queue | Tree | Heap | B | 2"></textarea></details><div><button>Save exam</button></div></form>`;
}
async function start(id) {
  const a = await api("exams/start", "POST", { exam: id });
  const end = performance.now() + a.deadline - a.now;
  failures.clear();
  shell(
    `<section class="clock row"><b>${esc(a.title)}</b><span id="saved">Saved answers restored</span><strong id="clock"></strong></section><div id="paper">${a.questions.map((q, i) => `<section><h2>${i + 1}. ${esc(q.text)} · ${q.marks} marks</h2>${q.options.map((o, j) => `<label class="option"><input name="${i}" type="radio" value="${j}" ${a.answers[i] === j ? "checked" : ""}>${esc(o)}</label>`).join("")}</section>`).join("")}</div>${button("Submit exam", "submitExam", id)}`,
  );
  if ($("sync")) $("sync").remove();
  const counter = document.createElement("span");
  $("clock").before(counter);
  function countAnswers() {
    counter.textContent =
      $("paper").querySelectorAll("input:checked").length +
      " / " +
      a.questions.length +
      " answered";
  }
  countAnswers();
  let pending = 0;
  $("paper").onchange = (e) => {
    const index = +e.target.name,
      answer = +e.target.value;
    countAnswers();
    pending++;
    $("saved").textContent = "Saving…";
    queue = queue.then(async () => {
      try {
        await api("exams/save", "POST", { exam: id, index, answer });
        failures.delete(index);
      } catch {
        failures.add(index);
      }
      pending--;
      $("saved").textContent = pending
        ? "Saving…"
        : failures.size
          ? "Reselect answers for Q " +
            [...failures].map((n) => n + 1).join(", ")
          : "Saved";
    });
  };
  $("paper").addEventListener("click", (e) => {
    if (e.target.matches("input:checked") && failures.has(+e.target.name))
      $("paper").onchange(e);
  });
  function tick() {
    const t = Math.max(0, Math.ceil((end - performance.now()) / 1000));
    $("clock").textContent =
      Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
    if (t === 0) {
      clearInterval(timer);
      $("paper").inert = true;
      $("saved").textContent = "Time ended. Auto-submitting saved answers…";
      setTimeout(() => location.reload(), 1200);
    }
  }
  timer = setInterval(tick, 500);
  tick();
}
export async function academicAction(action, id, b) {
  switch (action) {
    case "buildQuestion": {
      $("qBuilder").innerHTML =
        '<div class="fields">' +
        ["Question", "Option A", "Option B", "Option C", "Option D"]
          .map(
            (label, i) =>
              "<label>" + label + '<input id="part' + i + '"></label>',
          )
          .join("") +
        '<label>Correct option<select id="correctKey"><option>A</option><option>B</option><option>C</option><option>D</option></select></label><label>Marks<input type="number" value="1" min="1" max="100" id="qMarks"></label></div><div class="inline">' +
        button("Append question", "appendQuestion") +
        button("Cancel", "cancelQuestion", "", "quiet") +
        "</div>";
      $("part0").focus();
      break;
    }
    case "cancelQuestion":
      $("qBuilder").innerHTML = "";
      break;
    case "appendQuestion": {
      const parts = [0, 1, 2, 3, 4].map((i) => $("part" + i).value.trim());
      if (
        !parts.every((t) => t && !t.includes("|")) ||
        new Set(parts.slice(1)).size !== 4 ||
        !$("qMarks").value ||
        !$("qMarks").checkValidity()
      )
        throw Error("Complete the question, four different options and marks.");
      const raw = document.querySelector("[name=raw]");
      raw.value = (
        raw.value.trim() +
        "\n" +
        [...parts, $("correctKey").value, $("qMarks").value].join(" | ")
      ).trim();
      raw.dispatchEvent(new Event("input", { bubbles: true }));
      $("qBuilder").innerHTML = "";
      break;
    }
    case "editExam":
      editor(await api("admin/courses"), id);
      $("examEditor").scrollIntoView();
      break;
    case "saveExam":
      if ($("part0"))
        throw Error("Append or cancel the current question first.");
      if (b.raw.trim())
        b.questions = b.raw
          .trim()
          .split(/\r?\n/)
          .map((line) => {
            const parts = line.split("|").map((s) => s.trim());
            if (parts.length !== 7)
              throw Error("Each question needs seven fields.");
            return {
              text: parts[0],
              options: parts.slice(1, 5),
              key: ["A", "B", "C", "D"].indexOf(parts[5].toUpperCase()),
              marks: Number(parts[6]),
            };
          });
      delete b.raw;
      return change("admin/exams", b, "Exam saved.");
    case "publishDates":
      return change(
        "admin/datesheet/publish",
        {},
        "Date sheet published.",
        "PATCH",
      );
    case "start":
      return start(id);
    case "submitExam":
      if (
        await ask(
          "Submit exam? " +
            $("paper").querySelectorAll("input:checked").length +
            " questions answered. This ends the attempt.",
          undefined,
          "Submit exam",
        )
      ) {
        $("paper").inert = true;
        await queue;
        if (failures.size) {
          $("paper").inert = false;
          throw Error("Reselect unsaved answers first.");
        }
        try {
          await api("exams/submit", "POST", { exam: id });
        } catch (e) {
          $("paper").inert = false;
          throw e;
        }
        clearInterval(timer);
        location.reload();
      }
      break;
    case "publishResults":
      if (await ask("Close this exam to further attempts and release marks?"))
        return change(
          "admin/results/publish",
          { exam: id },
          "Results published.",
          "PATCH",
        );
      break;
    case "correct": {
      const marks = await ask(
        "Corrected marks",
        rows.find((r) => r.id == id).marks,
      );
      if (marks !== null)
        return change(
          "admin/results",
          { id, marks },
          "Marks updated.",
          "PATCH",
        );
      break;
    }
  }
}

document.addEventListener("input", (e) => {
  if (e.target.name === "raw")
    $("qCount").textContent =
      e.target.value.split(/\r?\n/).filter((s) => s.trim()).length +
      " questions";
});
