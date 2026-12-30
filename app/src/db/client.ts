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
-- Shared staffing proposals (doc 15): a plan the assistant prepared, validated together by the people it is shared with.
-- status: draft | shared | approved | rejected | applied | cancelled. decision: pending | approved | rejected.
CREATE TABLE IF NOT EXISTS proposals (
  id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, deal_id TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL,
  created_on TEXT NOT NULL, status TEXT NOT NULL, updated_on TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS proposal_reviews (
  proposal_id TEXT NOT NULL, reviewer TEXT NOT NULL, decision TEXT NOT NULL, comment TEXT, decided_on TEXT,
  PRIMARY KEY (proposal_id, reviewer)
);
CREATE TABLE IF NOT EXISTS proposal_comments (
  id TEXT PRIMARY KEY, proposal_id TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, at TEXT NOT NULL, on_day TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS proposal_comments_by_proposal ON proposal_comments (proposal_id);

-- Go / no go answers given on the matching cards (doc 16). A no go is only hidden for the session; the answer and its reason are kept,
-- so the tool can later suggest changes to its rules (a person decides). decision: go | no_go.
CREATE TABLE IF NOT EXISTS match_decisions (
  id TEXT PRIMARY KEY, deal_id TEXT NOT NULL, role_id TEXT NOT NULL, person_id TEXT NOT NULL, decision TEXT NOT NULL,
  reason TEXT, score INTEGER, decided_by TEXT NOT NULL, decided_at TEXT NOT NULL, decided_on TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS match_decisions_by_role ON match_decisions (role_id);

CREATE TABLE IF NOT EXISTS embeddings (
  kind TEXT NOT NULL, item_id TEXT NOT NULL, model TEXT NOT NULL, text_hash TEXT NOT NULL, vector BLOB NOT NULL, updated_at TEXT NOT NULL,
  PRIMARY KEY (kind, item_id)
);

-- Alert follow-up, shared by everybody who can see the alert (an alert with no row is "new").
-- updated_on is the day in the app's own calendar (the demo has a fixed "today"); the age of a case is counted from it.
-- status: seen | waiting | snoozed | dismissed | resolved | archived. archive_reason: cleared | aged.
CREATE TABLE IF NOT EXISTS alert_cases (
  alert_key TEXT PRIMARY KEY, status TEXT NOT NULL, owner_id TEXT, note TEXT, snoozed_until TEXT,
  updated_at TEXT NOT NULL, updated_on TEXT NOT NULL, updated_by TEXT NOT NULL, archive_reason TEXT,
  alert_json TEXT NOT NULL -- the alert as last seen, so an archived alert can still be read when its cause is gone
);

-- A question asked about an alert on another tool (Slack), and the answer once it comes back.
CREATE TABLE IF NOT EXISTS alert_asks (
  id TEXT PRIMARY KEY, alert_key TEXT NOT NULL, asked_by TEXT NOT NULL, asked_at TEXT NOT NULL, asked_on TEXT NOT NULL, recipient_id TEXT NOT NULL,
  message_id TEXT NOT NULL, question TEXT NOT NULL, due_date TEXT NOT NULL,
  reply_text TEXT, replied_at TEXT, replied_on TEXT, replied_by TEXT, proposal TEXT
);
CREATE INDEX IF NOT EXISTS alert_asks_key ON alert_asks (alert_key);

-- Every action an alert proposed that a person decided on (approved and run, failed, or rejected).
-- status: running | done | failed | rejected. A "running" row also blocks a second click on the same action.
CREATE TABLE IF NOT EXISTS action_log (
  id TEXT PRIMARY KEY, alert_key TEXT NOT NULL, proposal_id TEXT NOT NULL, connector_id TEXT NOT NULL, tool TEXT NOT NULL,
  args TEXT NOT NULL, summary TEXT NOT NULL, decided_by TEXT NOT NULL, decided_at TEXT NOT NULL, decided_on TEXT NOT NULL,
  status TEXT NOT NULL, result TEXT, error TEXT
);
CREATE INDEX IF NOT EXISTS action_log_key ON action_log (alert_key);

-- What happened to a skill: submitted, approved, rejected, retired. The history a reviewer and the owner can read.
CREATE TABLE IF NOT EXISTS skill_reviews (
  id TEXT PRIMARY KEY, skill_id TEXT NOT NULL, version INTEGER NOT NULL, action TEXT NOT NULL, actor TEXT NOT NULL,
  note TEXT, at TEXT NOT NULL, on_day TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS skill_reviews_skill ON skill_reviews (skill_id);`;

/**
 * Columns added after the first release. SQLite cannot add a column "if missing", so the table is read first.
 * Old skills keep working: the status "published" is read as "active" (see `db/store.ts`).
 */
function addMissingColumns(conn: Database.Database): void {
  const columns = (conn.prepare('PRAGMA table_info(llm_skills)').all() as { name: string }[]).map((c) => c.name);
  if (columns.length && !columns.includes('scope')) conn.exec("ALTER TABLE llm_skills ADD COLUMN scope TEXT NOT NULL DEFAULT 'shared'");
}

let connection: Database.Database | null = null;

/** Returns the shared SQLite connection, opened on first use (WAL mode, foreign keys on). Throws if the database file does not exist. */
export function db(): Database.Database {
  if (!connection) {
    if (!fs.existsSync(DB_PATH)) throw new Error(`Database not found at ${DB_PATH}. Run "npm run seed" first.`);
    connection = new Database(DB_PATH);
    connection.pragma('journal_mode = WAL');
    connection.pragma('foreign_keys = ON');
    connection.exec(ADDED_TABLES);
    addMissingColumns(connection);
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
