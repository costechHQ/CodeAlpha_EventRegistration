import { Database } from 'bun:sqlite';
import { join } from 'node:path';

// tests set DB_PATH so they never touch the real database
const db = new Database(process.env.DB_PATH || join(import.meta.dir, '../events.db'), { create: true });

// SQLite ignores foreign keys unless this is switched on
db.run('PRAGMA foreign_keys = ON');

db.run(`
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL,
    starts_at TEXT NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity > 0),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`);

// NOCASE makes Ada@x.com and ada@x.com count as the same person
db.run(`
  CREATE TABLE IF NOT EXISTS registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (event_id, email)
  )
`);

export default db;
