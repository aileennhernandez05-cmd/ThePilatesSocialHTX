CREATE TABLE social_notes (
 id TEXT PRIMARY KEY NOT NULL,
 author TEXT NOT NULL,
 topic TEXT NOT NULL,
 idea TEXT NOT NULL,
 permission INTEGER NOT NULL DEFAULT 0,
 bucket TEXT NOT NULL,
 submitted INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'sealed',
 draw_key TEXT UNIQUE,
 drawn INTEGER,
 featured INTEGER
);
--> statement-breakpoint
CREATE INDEX note_bucket ON social_notes(bucket,submitted);
--> statement-breakpoint
CREATE INDEX note_pool ON social_notes(state,drawn);
