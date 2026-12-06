import Database from 'better-sqlite3';
import fs from 'node:fs'; import path from 'node:path';
import { runMigrations } from './migrations';
let db: Database.Database | null = null;
export function getDb(dbPath?: string): Database.Database {
  if (db) return db;
  const p = dbPath || process.env.DATABASE_PATH || './data/bot.db';
  fs.mkdirSync(path.dirname(path.resolve(p)), { recursive: true });
  db = new Database(p);
  db.pragma('journal_mode = WAL'); db.pragma('foreign_keys = ON');
  runMigrations(db);
  return db;
}
export function closeDb(): void { db?.close(); db = null; }
