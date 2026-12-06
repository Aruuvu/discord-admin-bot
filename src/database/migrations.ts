import type Database from 'better-sqlite3';
// Schema versioned via PRAGMA user_version. Migrations are idempotent CREATE TABLE IF NOT EXISTS.
export const SCHEMA_VERSION = 2;
export function runMigrations(db: Database.Database): void {
  const current = (db.pragma('user_version') as number) || 0;
  db.exec(`
  CREATE TABLE IF NOT EXISTS guild_config (
    guild_id TEXT PRIMARY KEY, log_channel_id TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS staff_roles (
    guild_id TEXT NOT NULL, role_id TEXT NOT NULL, access TEXT NOT NULL CHECK (access IN ('moderator','administrator')),
    created_by TEXT NOT NULL, created_at INTEGER NOT NULL,
    PRIMARY KEY (guild_id, role_id)
  );
  CREATE TABLE IF NOT EXISTS cases (
    case_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, target_user_id TEXT NOT NULL,
    moderator_user_id TEXT NOT NULL, action TEXT NOT NULL, reason TEXT NOT NULL,
    duration_seconds INTEGER, created_at INTEGER NOT NULL, expires_at INTEGER,
    result TEXT NOT NULL DEFAULT 'success', dm_status TEXT NOT NULL DEFAULT 'not_attempted',
    removed_by TEXT, removed_reason TEXT, removed_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_cases_guild_target ON cases (guild_id, target_user_id);
  CREATE INDEX IF NOT EXISTS idx_cases_guild_created ON cases (guild_id, created_at);
  CREATE TABLE IF NOT EXISTS honeypot_config (
    guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
    punishment TEXT NOT NULL DEFAULT 'TIMEOUT' CHECK (punishment IN ('TIMEOUT','KICK','BAN')),
    timeout_seconds INTEGER NOT NULL DEFAULT 600, threshold INTEGER NOT NULL DEFAULT 3,
    escalation TEXT NOT NULL DEFAULT 'none' CHECK (escalation IN ('none','escalate')),
    reset_seconds INTEGER NOT NULL DEFAULT 86400, custom_reason TEXT NOT NULL DEFAULT 'Honey Pot violation',
    warn_first INTEGER NOT NULL DEFAULT 1, dm_notify INTEGER NOT NULL DEFAULT 1,
    dry_run INTEGER NOT NULL DEFAULT 0, exempt_roles TEXT NOT NULL DEFAULT '[]', exempt_users TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    PRIMARY KEY (guild_id, channel_id)
  );
  CREATE TABLE IF NOT EXISTS honeypot_counts (
    guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, user_id TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0, first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL,
    PRIMARY KEY (guild_id, channel_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS honeypot_events (
    message_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL,
    user_id TEXT NOT NULL, created_at INTEGER NOT NULL, action_taken TEXT
  );
  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT, actor_id TEXT NOT NULL,
    target_id TEXT, action TEXT NOT NULL, result TEXT NOT NULL, case_id TEXT,
    detail TEXT, created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_audit_guild_created ON audit_logs (guild_id, created_at);
  CREATE TABLE IF NOT EXISTS lock_states (
    guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, everyone_send_messages INTEGER,
    locked_by TEXT NOT NULL, locked_at INTEGER NOT NULL, reason TEXT,
    PRIMARY KEY (guild_id, channel_id)
  );
  CREATE TABLE IF NOT EXISTS webhook_records (
    webhook_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL,
    name TEXT NOT NULL, encrypted_token TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS presence_config (
    id INTEGER PRIMARY KEY CHECK (id = 1), status TEXT NOT NULL, activity_type TEXT NOT NULL,
    activity_text TEXT NOT NULL DEFAULT '', streaming_url TEXT, details TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT '', large_image TEXT, large_text TEXT, small_image TEXT, small_text TEXT, updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS dm_cooldowns (
    guild_id TEXT NOT NULL, moderator_id TEXT NOT NULL, last_sent INTEGER NOT NULL,
    PRIMARY KEY (guild_id, moderator_id)
  );
  `);
  // v2: Rich Presence fields on presence_config (for existing v1 databases).
  const cols = db.prepare(`PRAGMA table_info(presence_config)`).all() as { name: string }[];
  const have = new Set(cols.map((c) => c.name));
  const addCol = (name: string, def: string) => { if (!have.has(name)) db.exec(`ALTER TABLE presence_config ADD COLUMN ${name} ${def}`); };
  addCol('details', `TEXT NOT NULL DEFAULT ''`);
  addCol('state', `TEXT NOT NULL DEFAULT ''`);
  addCol('large_image', `TEXT`);
  addCol('large_text', `TEXT`);
  addCol('small_image', `TEXT`);
  addCol('small_text', `TEXT`);
  if (current < SCHEMA_VERSION) db.pragma(`user_version = ${SCHEMA_VERSION}`);
}
