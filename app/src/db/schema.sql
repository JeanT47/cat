-- Cat's-Eye database schema (SQLite). All data is synthetic.
-- Lists stored as JSON text: people.skills, people.sectors, people.languages, deals.split.

CREATE TABLE locations (id TEXT PRIMARY KEY, name TEXT NOT NULL, country TEXT NOT NULL, tz TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL);
CREATE TABLE skills    (id TEXT PRIMARY KEY, name TEXT NOT NULL, domain TEXT NOT NULL);
CREATE TABLE sectors   (id TEXT PRIMARY KEY, name TEXT NOT NULL);

CREATE TABLE people (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL,
  location_id TEXT NOT NULL REFERENCES locations(id),
  fn TEXT NOT NULL, seniority TEXT NOT NULL, years_experience INTEGER NOT NULL, background TEXT NOT NULL,
  contract_pct INTEGER NOT NULL, daily_cost REAL NOT NULL,
  languages TEXT NOT NULL, skills TEXT NOT NULL, sectors TEXT NOT NULL
);

CREATE TABLE clients (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, sector_id TEXT NOT NULL REFERENCES sectors(id),
  size TEXT NOT NULL, region TEXT NOT NULL, country TEXT NOT NULL,
  site_city TEXT NOT NULL, site_tz TEXT NOT NULL, site_lat REAL NOT NULL, site_lon REAL NOT NULL,
  is_real INTEGER NOT NULL
);

CREATE TABLE deals (
  id TEXT PRIMARY KEY, client_id TEXT NOT NULL REFERENCES clients(id), name TEXT NOT NULL, status TEXT NOT NULL,
  value_usd REAL NOT NULL, days_sold INTEGER NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL,
  mode TEXT NOT NULL, probability REAL NOT NULL, account_lead_id TEXT NOT NULL, split TEXT NOT NULL
);

CREATE TABLE deal_roles (
  id TEXT PRIMARY KEY, deal_id TEXT NOT NULL REFERENCES deals(id), seniority TEXT NOT NULL,
  skill_id TEXT NOT NULL REFERENCES skills(id), min_level INTEGER NOT NULL, fte REAL NOT NULL,
  daily_rate REAL NOT NULL, on_site_days_per_week INTEGER NOT NULL
);

CREATE TABLE assignments (
  id TEXT PRIMARY KEY, person_id TEXT NOT NULL REFERENCES people(id), deal_role_id TEXT NOT NULL REFERENCES deal_roles(id),
  start TEXT NOT NULL, end TEXT NOT NULL, allocation_pct INTEGER NOT NULL
);
CREATE INDEX idx_assignments_person ON assignments(person_id);

CREATE TABLE absences (id TEXT PRIMARY KEY, person_id TEXT NOT NULL REFERENCES people(id), start TEXT NOT NULL, end TEXT NOT NULL, type TEXT NOT NULL);

CREATE TABLE travel_legs (
  id TEXT PRIMARY KEY, person_id TEXT NOT NULL REFERENCES people(id), assignment_id TEXT NOT NULL REFERENCES assignments(id),
  date TEXT NOT NULL, from_city TEXT NOT NULL, to_city TEXT NOT NULL, hours REAL NOT NULL
);

CREATE TABLE targets (id TEXT PRIMARY KEY, scope TEXT NOT NULL, metric TEXT NOT NULL, quarter_start TEXT NOT NULL, value REAL NOT NULL);

CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, location_id TEXT);

CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Application state written while using the tool.
CREATE TABLE staffing_requests (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL, requested_by TEXT NOT NULL, deal_id TEXT,
  description TEXT NOT NULL, skill_id TEXT, seniority TEXT, allocation_pct INTEGER NOT NULL,
  start TEXT NOT NULL, end TEXT NOT NULL, location_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open', decided_by TEXT, decision_note TEXT,
  person_id TEXT,           -- a specific person asked for (optional)
  replaces_person_id TEXT   -- somebody already on the deal who should be replaced (optional)
);

CREATE TABLE alert_states (
  alert_key TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL, snoozed_until TEXT, note TEXT, updated_at TEXT NOT NULL,
  PRIMARY KEY (alert_key, user_id)
);

CREATE TABLE outbox (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL, created_by TEXT NOT NULL, to_label TEXT NOT NULL, subject TEXT NOT NULL,
  body TEXT NOT NULL, status TEXT NOT NULL, error TEXT
);

CREATE TABLE alert_rules (id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1, params TEXT NOT NULL);

CREATE TABLE audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, entity TEXT NOT NULL, detail TEXT NOT NULL);

CREATE TABLE llm_skills (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, instructions TEXT NOT NULL,
  allowed_tools TEXT NOT NULL, allowed_roles TEXT NOT NULL, owner TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft'
);

CREATE TABLE proposed_changes (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL, source_kind TEXT NOT NULL, source_text TEXT NOT NULL,
  extracted TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', decided_by TEXT
);

CREATE TABLE staffing_plans (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL, created_by TEXT NOT NULL, deal_id TEXT NOT NULL,
  plan TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft'
);

-- Slack-style messages: drafts first, then posted to the simulated channel feed (or to a real channel through a webhook).
CREATE TABLE slack_messages (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL, created_by TEXT NOT NULL, channel TEXT NOT NULL, text TEXT NOT NULL,
  deal_id TEXT, link TEXT, status TEXT NOT NULL DEFAULT 'draft', error TEXT
);
