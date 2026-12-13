CREATE TABLE IF NOT EXISTS social_records (
 namespace TEXT NOT NULL,
 key TEXT NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 version INTEGER NOT NULL DEFAULT 1,
 PRIMARY KEY(namespace,key)
) WITHOUT ROWID;
