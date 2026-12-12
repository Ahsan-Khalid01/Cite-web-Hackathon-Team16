CREATE TABLE draws(id INTEGER PRIMARY KEY,course INTEGER REFERENCES courses,secret TEXT,commitment TEXT,capacity INTEGER,deadline INTEGER,settled INTEGER);
--> statement-breakpoint
CREATE UNIQUE INDEX one_open_round ON draws(course) WHERE settled IS NULL;
--> statement-breakpoint
CREATE TABLE tickets(draw INTEGER REFERENCES draws,student INTEGER REFERENCES users,ticket TEXT UNIQUE,rank INTEGER,outcome TEXT,PRIMARY KEY(draw,student));
--> statement-breakpoint
CREATE TABLE events(id INTEGER PRIMARY KEY,actor INTEGER,summary TEXT,stamp INTEGER);
