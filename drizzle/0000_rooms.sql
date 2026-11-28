CREATE TABLE rooms (
  code TEXT PRIMARY KEY NOT NULL,
  version INTEGER NOT NULL,
  data_json TEXT NOT NULL,
  last_mutation TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE room_actions (
  room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  member_id TEXT NOT NULL,
  action_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  applied_version INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (room_code, member_id, action_id)
);
--> statement-breakpoint
CREATE INDEX rooms_updated_at_idx ON rooms(updated_at);
