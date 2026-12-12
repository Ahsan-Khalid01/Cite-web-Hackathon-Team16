import { questions } from "./questions.js";
import { db, run, hash, token, transaction } from "./db.js";
import { readFileSync } from "node:fs";
const now = Date.now(),
  day = 86400000;
transaction(() => {
  if (process.env.HOSTED === "1" || process.env.NODE_ENV === "production") {
    if (
      process.env.INIT_EMPTY !== "1" ||
      db.prepare("SELECT 1 FROM sqlite_master WHERE type='table'").get()
    )
      throw Error("Hosted reset blocked.");
  }
  for (const table of [
    "events",
    "tickets",
    "draws",
    "results",
    "examAttempts",
    "exams",
    "registrations",
    "registrationWindows",
    "notifications",
    "courses",
    "challans",
    "users",
  ])
    db.exec("DROP TABLE IF EXISTS " + table);
  db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("rounds.sql", import.meta.url), "utf8"));
  const names = [
    "Portal Admin",
    "Areeba Shah",
    "Zain Ali",
    "Hina Noor",
    "Talha Khan",
    "Maira Javed",
    "Bilal Aziz",
    "Anaya Asif",
    "Hadi Noor",
    "Rida Iqbal",
    "Hassan Saad",
  ];
  for (let i = 0; i <= 55; i++) {
    const roll = i ? "SP26-BCS-" + String(i).padStart(3, "0") : "ADMIN";
    run(
      "INSERT INTO users VALUES(?,?,?,?,?,?,?,?,?)",
      i,
      names[i] || "Demo Student " + i,
      roll,
      roll.toLowerCase() + "@demo.test",
      hash(
        process.env.HOSTED === "1"
          ? i
            ? process.env.STUDENT_PASSWORD
            : process.env.ADMIN_PASSWORD
          : i
            ? "Study@26"
            : "Manage@26",
      ),
      i ? "student" : "admin",
      4,
      "CS",
      +(i === 3),
    );
    if (i)
      run(
        "INSERT INTO challans VALUES(?,?,?,?,?,?,?,?,?)",
        i,
        "CF-26-" + (1000 + i),
        i,
        4,
        78500,
        new Date(now + (i === 3 ? -2 : 10) * day).toISOString().slice(0, 10),
        i === 2 || i === 3 ? "generated" : "paid",
        i === 2 || i === 3 ? null : now,
        token(),
      );
  }
  run(
    "INSERT INTO registrationWindows VALUES(4,?,?,1)",
    now - day,
    now + 30 * day,
  );
  const titles = [
    "Data Structures",
    "Database Systems",
    "Computer Networks",
    "Software Engineering",
    "Operating Systems",
    "Web Engineering",
    "Information Security",
    "Artificial Intelligence",
    "Linear Algebra",
    "Cloud Computing",
  ];
  titles.forEach((t, i) =>
    run(
      "INSERT INTO courses VALUES(?,?,?,?,?,?,?,0)",
      i + 1,
      "CS" + (241 + i),
      t,
      i === 8 ? 2 : 3,
      4,
      "CS",
      [36, 40, 32, 36, 35, 30, 3, 5, 40, 30][i],
    ),
  );
  for (const [s, c] of [
    [1, 1],
    [1, 2],
    [1, 3],
    [1, 4],
    [1, 5],
    [1, 6],
    [2, 1],
    [3, 1],
    [4, 7],
    [5, 7],
    [6, 7],
    [7, 7],
  ]) {
    run(
      "INSERT INTO registrations(student,course,status,createdAt) VALUES(?,?,?,?)",
      s,
      c,
      s === 7 ? "waitlisted" : "registered",
      now,
    );
    if (s !== 7)
      run("UPDATE courses SET enrolledCount=enrolledCount+1 WHERE id=?", c);
  }
  // The seventh entry intentionally conflicts with the second, but stays in draft.
  for (let i = 1; i <= 7; i++) {
    const course = i === 7 ? 6 : i;
    const time = i === 1 ? now - 60000 : now + (i === 7 ? 2 : i) * day;
    const local = new Date(time + 18000000).toISOString();
    const start = Math.floor(time / 60000) * 60000;
    run(
      "INSERT INTO exams VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,0,0)",
      i,
      course,
      titles[course - 1] + " · " + (i === 7 ? "Final" : "Midterm"),
      i === 7 ? "final" : "midterm",
      local.slice(0, 10),
      local.slice(11, 16),
      i === 1 ? 10 : 60,
      "Hall " + (i === 7 ? 2 : i),
      i === 1 ? 20 : 0,
      i === 1 ? JSON.stringify(questions) : "[]",
      start,
      start + (i === 1 ? 120 : 60) * 60000,
      +(i !== 7),
    );
  }
  // Historical graded attempt for demonstrating the running CGPA.
  const past = now - 125 * day,
    stamp = new Date(past + 18000000).toISOString();
  run(
    "INSERT INTO courses VALUES(11,'CS135','Programming Fundamentals',4,3,'CS',40,0)",
  );
  run(
    "INSERT INTO exams VALUES(8,11,'Programming Fundamentals · Final','final',?,?,60,'Hall 3',20,?,?,?,1,1,0)",
    stamp.slice(0, 10),
    stamp.slice(11, 16),
    JSON.stringify(questions),
    past,
    past + 3600000,
  );
  run(
    "INSERT INTO examAttempts VALUES(1,8,1,?,?,?,?,?)",
    JSON.stringify({ 0: 1, 1: 2, 2: 0, 3: 3, 4: 0, 5: 2, 6: 1, 7: 3 }),
    past,
    past + 1800000,
    16,
    "submitted",
  );
  run("INSERT INTO results VALUES(1,8,1,16,'A-',3,?)", past + day);
});
console.log("Demo data ready");
