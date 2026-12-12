# CampusFlow · University Chaos

CITE 2026, Team 16 · Iman Nasir, Ahsan Khalid and Haseeba Ajmeer

CampusFlow is a local, full-stack academic portal. The browser uses HTML, CSS and JavaScript ES modules. Node.js serves the static pages and JSON API on one origin. SQLite persists data in campus.db. All portal identities and payments are synthetic. No network service or payment provider is required.

## What to demonstrate first

1. Open the local app in two independent browser profiles. Select Admin in one and Unpaid student in the other. Use **Live monitor** on the admin side. Pay in the student window and register for CS248. Watch the money, seat count and recent activity change after the next sync. Two tabs in one profile share the same login.
2. Use **Add student** to issue a fictional student login and custom challan together. Use a fresh roll number and a demo password. Sign in with the new account to verify that it starts empty. Rejected challans can be reopened by the admin with a new code. Previous codes stop working.
3. In **Manage courses** add a new one-seat course, then choose **Seat draws**. Select that course and open a 120-second round. Record the published SHA-256 commitment. Enter once each as SP26-BCS-008 and SP26-BCS-009 while entries are open. Sign out between students or use separate profiles. Standard registration for the course is locked while the draw exists.
4. After the deadline click **Allocate seats** in Admin. Click **Verify ranking** and download evidence. Both students can find their own anonymous ticket and see the ordered results. The draw places eligible applicants into seats or the waitlist in hash order. Dropping the winning seat promotes the first eligible waiting student. Use the roster to check the outcome.
5. For exams, **Build a question** creates an MCQ row from form fields. Append at least ten, or paste demo-mcqs.txt. Save, resolve the intentional draft clash, then publish. For practical exam practice use a new exam if your existing attempt expired.

The draw commitment is SHA-256(secret). Ranking sorts the hexadecimal SHA-256(secret + ":" + ticket) values in ascending order. Entries are anonymous in the evidence file. Payment, credit capacity and timetable are rechecked at allocation. Verification checks the commitment and ticket ordering. It cannot independently prove the administrator included every applicant or validate confidential eligibility data. Standard courses keep immediate registration and FIFO promotion. A closed window must be reopened before allocation.

## Start here

Install **Node.js 24 LTS** with npm. Extract the ZIP into a writable folder. Open a terminal in the folder containing package.json. There are zero third-party dependencies, so installation ends with Node. On Windows, double-click **Start-Windows.cmd** to initialize a missing database and start the app, or use the commands below.

```sh
node --version
node backend/seed.js
node backend/server.js
```

Open **http://127.0.0.1:8080**. The frontend starts with the server. No client build, XAMPP or separate database is needed. To change the port copy .env.example to .env and edit PORT. A node:sqlite experimental warning on some Node versions is harmless. If PowerShell blocks npm scripts use npm.cmd or the node commands above.

- Stop the server with Ctrl+C. Restart with `npm start`. Restarting invalidates sessions and keeps records.
- **Reset only for a fresh demo** by stopping the server and running `npm run seed` followed by `npm start`. This recreates all portal tables and starts a new two-hour exam window. Do not reset during a demo.
- Use a regular and private browser window for independent student and admin sessions. Tabs in one profile share a cookie.

## Dummy accounts

| Login | Password | Role and demo |
| --- | --- | --- |
| ADMIN | Manage@26 | Admin, reports, fees, courses, exams, results |
| SP26-BCS-001 | Study@26 | Student, paid, 18 credits, six exams and semester 3 history |
| SP26-BCS-002 | Study@26 | Student, unpaid, already on CS241 roster to demonstrate a blocked exam |
| SP26-BCS-003 | Study@26 | Student, unpaid and flagged as a defaulter |
| SP26-BCS-004 through 006 | Study@26 | Students occupying all three CS247 seats |
| SP26-BCS-007 | Study@26 | Student first in CS247 queue |
| SP26-BCS-008 through 055 | Study@26 | Paid students with space to register |

Email is also accepted, for example sp26-bcs-002@demo.test. Accounts 002 and 003 model existing enrollments with outstanding balances. All new registrations require payment.

## Five-minute judging walkthrough

1. Sign in as 002. Try to register for CS242 before paying. Check the blocked date sheet. Copy the unpaid challan details and use Verify challan. Change one digit to see an invalid response. Pay in Fee & challan. Verify the new code, then register for CS242. Print the receipt or registration slip with the browser's Save as PDF option.
2. Log in as 008 and join full CS247. Drop CS247 as 004. Check the dashboard of 007 for the automatic promotion. View the updated roster and export it under Window & reports. Close registration and retry as a student. Reopen before continuing.
3. As 001, try a seventh course to demonstrate the 18-credit limit. Type /admin in the address bar to demonstrate redirection. Run the independent load test below.
4. As admin, open Exam schedule and click Publish date sheet. The seeded Web Engineering final is an **intentional draft clash** with Database Systems. Changing just the room still conflicts for 001. Edit the draft to a free date eight days from today, save, then publish. Change the room after publication to trigger a Revised badge and an in-app update. The other six entries are already published.
5. As 001 open Online exams and start Data Structures within two hours of seeding. The timer is ten minutes or the remaining window, whichever is shorter. Select an answer, wait for Saved, refresh, and select Resume exam. Submit once. My results initially shows only the prior semester. Admin selects CS241 under Publish results and publishes. Refresh My results to see both semesters. Correct marks from admin, refresh again and export CSV. Publishing ends further starts and is blocked during active attempts.
6. For a new online exam, set date and start in Pakistan time, set a duration and optional later closing time. Expand Online MCQs and paste the contents of **demo-mcqs.txt**. Each line holds a question, four unique options, key letter and points, separated by vertical bars. Leave MCQs blank for an in-person schedule entry. Publish the date sheet. A one-minute exam is useful for a live timeout demo.

## Repeatable checks

```sh
npm test
npm run load-test
```

Direct equivalents are `node backend/test.js` and `node backend/load.js`. Both commands create isolated temporary SQLite databases and real HTTP servers on ephemeral loopback ports. The active demo is untouched. The load test authenticates 50 distinct students first and dispatches 50 concurrent POST requests for five CS248 seats. It checks responses, registration rows and the seat counter. Expected output, excluding machine-dependent timing, is

```text
CS248 | 50 parallel HTTP requests | 5 succeeded | 45 full | 5 rows | 5 seats
```

The integration suite checks unauthorized access, payment replay, fake codes, ownership, credit cap, duplicate registrations, FIFO promotion, registration closure, schedule clashes, exam eligibility, hidden keys, resume, expired attempts, result release, corrections, capacity changes, notifications and logout.

## Design choices for the live review

- **Authentication** uses per-user salts and scrypt hashes. A server-generated key signs four-hour HS256 JWTs in HttpOnly SameSite=Strict cookies. State changes require JSON and check the browser origin. Logout revokes the token. The server derives student identity and role from the session. Student pages receive no exam keys. Admin editors can replace questions without receiving stored keys.
- **Payments** use a unique semester challan per student. The update only succeeds on a generated row. It rotates a random 96-bit verification code and clears the defaulter flag in the same transaction. Rejected payments stop new registrations and exam access. The public lookup reveals no identity. A rejected challan requires finance review outside this demo.
- **Seat integrity** uses BEGIN IMMEDIATE, a conditional UPDATE where enrolledCount is below capacity, a database CHECK and a unique student/course pair. Booking, dropping and promotion are transactional. FIFO uses request time then row ID. Ineligible candidates are skipped. Capacity increases also promote students. No waitlisted credits count until a seat is awarded. Initial allocation is first committed, with a transparent queue after capacity.
- **Registration-day load** uses indexes for roll numbers, codes, fee status and queue order, rate limits on login, verification and registration, paginated directory and fee queries, narrow projections, asynchronous password hashing, progress indicators and retry messages. The course catalogue supports local text filtering. SQLite uses WAL and a busy timeout.
- **Exam integrity** uses persisted individual answers and one attempt per student/exam. A server sweep every second, plus checks at academic requests, grades expired attempts even with the tab closed. Incoming late changes are rejected. Scheduling checks room and shared enrollments using half-open intervals. Schedule revisions notify registered students. Attempts lock the exam definition.
- **Grades** are based on percentage thresholds. A ≥85 earns 4.0, A− ≥80 earns 3.7, B+ ≥75 earns 3.3, B ≥70 earns 3.0, B− ≥65 earns 2.7, C+ ≥60 earns 2.3, C ≥55 earns 2.0, D ≥50 earns 1.0 and F below 50 earns 0. Each semester pools published marks and maximum marks within a course, applies the scale, then weights by course credits. CGPA divides accumulated weighted points by accumulated credits. A correction changes the official result while preserving the attempt's raw score. Admin summaries use percentages across graded attempts.

## Project map and route equivalents

- backend/schema.sql, db.js and seed.js define persistence and fixtures. server.js handles routing, JWT sessions and fees. registration.js owns capacity and rosters. academics.js owns schedules, MCQs and results.
- frontend/app.js handles navigation, student and admin views. academic.js handles exam and transcript views. design.js contains inline SVG assets. screenshots/ contains captured browser runs.
- The API uses /api as its prefix. Auth uses POST auth/login, GET auth/me and POST auth/logout. Fees use GET fees/my-challan, POST fees/pay for the signed-in student and GET fees/verify?number=...&code=....
- GET courses and registrations/my include registration state, credits and notices. POST registrations accepts {course, wait}. DELETE registrations accepts {id}. Admin routes include admin/stats, admin/students, admin/fees, admin/courses, admin/window and admin/roster.
- GET exams/datesheet/my returns the student's published schedule. POST exams/start, exams/save and exams/submit take exam in JSON. GET results/my and results/cgpa return the transcript. Admin uses POST admin/exams and PATCH admin/datesheet/publish, admin/results/publish and admin/results.

## Scope and limitations

This build targets a single-machine competition demo with one active CS semester and a previous transcript fixture. Optional teacher accounts, live bank processing and email are absent. A 50-request test does not establish 8,000-user capacity. A production rollout would use a managed SQL server with row locks, background jobs, persistent revocation and rate-limit stores, HTTPS and Secure cookies, audit trails, distributed load testing and a formal appeal process. Visible pages check for changes every 6.5 seconds. In-progress forms and exams are protected from automatic replacement. All scheduled times use PKT (UTC+5).

## Sprint history

1. Identity, seeded schema, challan payment and verification.
2. Registration, waitlist, reporting and HTTP load simulation.
3. Scheduling, timed exams, publication and GPA.
4. Browser checks, UX, regression coverage and packaging.
For an alternate persistent Docker deployment, see [DEPLOY.md](DEPLOY.md). Local credentials only apply to the local build.

## Search and export

In Admin → Challans, search by any part of the student name, roll number or challan number. You can combine search with status. Export CSV includes all matching pages. For course rosters and results, select the course before exporting. Choose Download CSV in the report preview. When downloads are restricted by an embedded browser, use Copy for Excel and paste into cell A1. If clipboard access is blocked, the text is selected for manual copying.
