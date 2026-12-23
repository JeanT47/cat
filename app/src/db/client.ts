/** SQLite connection. The database file lives in app/data and is rebuilt by `npm run seed`. */
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const DB_PATH = process.env.STAFFING_DB ?? path.join(process.cwd(), 'data', 'cats-eye.db');

/**
 * Tables added after the first release. They are created when the database is opened if they are missing,
 * so an existing database gets them without being rebuilt (the seed would erase its data).
 * `vector` holds float32 numbers, 4 bytes each; `text_hash` says which text the vector was made from.
 */
const ADDED_TABLES = `
CREATE TABLE IF NOT EXISTS embeddings (
  kind TEXT NOT NULL, item_id TEXT NOT NULL, model TEXT NOT NULL, text_hash TEXT NOT NULL, vector BLOB NOT NULL, updated_at TEXT NOT NULL,
  PRIMARY KEY (kind, item_id)
);`;

let connection: Database.Database | null = null;

/** Returns the shared SQLite connection, opened on first use (WAL mode, foreign keys on). Throws if the database file does not exist. */
export function db(): Database.Database {
  if (!connection) {
    if (!fs.existsSync(DB_PATH)) throw new Error(`Database not found at ${DB_PATH}. Run "npm run seed" first.`);
    connection = new Database(DB_PATH);
    connection.pragma('journal_mode = WAL');
    connection.pragma('foreign_keys = ON');
    connection.exec(ADDED_TABLES);
  }
  return connection;
}

/** Creates a fresh, empty database from schema.sql (used by the seed script and by tests). */
export function createDatabase(file: string): Database.Database {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (file !== ':memory:' && fs.existsSync(file)) fs.rmSync(file);
  const fresh = new Database(file);
  fresh.pragma('foreign_keys = ON');
  fresh.exec(fs.readFileSync(path.join(process.cwd(), 'src', 'db', 'schema.sql'), 'utf8'));
  fresh.exec(ADDED_TABLES);
  return fresh;
}

/** Path of the database file (the `STAFFING_DB` variable if set, else `data/cats-eye.db`). */
export const DEFAULT_DB_PATH = DB_PATH;
