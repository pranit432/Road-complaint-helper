// SQLite database. Tables are created when the app first opens it.

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  phone TEXT UNIQUE NOT NULL,
  pin_hash TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  lock_count INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS complaints (
  id INTEGER PRIMARY KEY,
  complaint_number TEXT UNIQUE NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id),
  issue_type TEXT NOT NULL,
  language TEXT NOT NULL,
  problem TEXT NOT NULL,
  city TEXT NOT NULL,
  place TEXT NOT NULL,
  landmark TEXT,
  duration TEXT,
  location_url TEXT,
  danger INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Prepared, not sent',
  shared_at TEXT,
  sent_confirmed_at TEXT,
  extraction_mode TEXT NOT NULL,
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`;

// Columns added after the first release. Each is added only if it is missing, so this is safe on every start.
const ADDED_COLUMNS = [
  ["complaints", "photo", "BLOB"],
  ["complaints", "photo_mime", "TEXT"],
  ["complaints", "photo_thumb", "BLOB"],
  // Rounded position, filled only when the person chose to be on the public map.
  ["complaints", "map_lat", "REAL"],
  ["complaints", "map_lng", "REAL"],
];

export function migrate(db) {
  for (const [table, column, type] of ADDED_COLUMNS) {
    const have = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
    if (!have) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
}

export function openDb(file) {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

export function getDb() {
  // Kept on globalThis so development reloads reuse one connection.
  globalThis.rchDb ??= openDb(process.env.DB_PATH || path.join(process.cwd(), "data", "app.db"));
  return globalThis.rchDb;
}
