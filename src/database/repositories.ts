import { getDb } from './connection';
export interface CaseRow { case_id: string; guild_id: string; target_user_id: string; moderator_user_id: string; action: string; reason: string; duration_seconds: number | null; created_at: number; expires_at: number | null; result: string; dm_status: string; removed_by: string | null; removed_reason: string | null; removed_at: number | null; }
export function createCase(c: Omit<CaseRow, 'removed_by' | 'removed_reason' | 'removed_at'>): CaseRow {
  const db = getDb();
  db.prepare(`INSERT INTO cases (case_id,guild_id,target_user_id,moderator_user_id,action,reason,duration_seconds,created_at,expires_at,result,dm_status) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(c.case_id, c.guild_id, c.target_user_id, c.moderator_user_id, c.action, c.reason, c.duration_seconds, c.created_at, c.expires_at, c.result, c.dm_status);
  return { ...c, removed_by: null, removed_reason: null, removed_at: null };
}
export function generateCaseId(guildId: string): string {
  // Unique, searchable per guild: <guild-suffix>-<timestamp base36>-<random>
  return `${guildId.slice(-4)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`.toUpperCase();
}
export function getCase(caseId: string, guildId: string): CaseRow | undefined {
  return getDb().prepare(`SELECT * FROM cases WHERE case_id=? AND guild_id=?`).get(caseId, guildId) as CaseRow | undefined;
}
export function getCasesForUser(guildId: string, userId: string, limit = 25): CaseRow[] {
  return getDb().prepare(`SELECT * FROM cases WHERE guild_id=? AND target_user_id=? ORDER BY created_at DESC LIMIT ?`).all(guildId, userId, limit) as CaseRow[];
}
export function getWarningsForUser(guildId: string, userId: string): CaseRow[] {
  return getDb().prepare(`SELECT * FROM cases WHERE guild_id=? AND target_user_id=? AND action='WARN' AND removed_at IS NULL ORDER BY created_at DESC`).all(guildId, userId) as CaseRow[];
}
export function removeCase(caseId: string, guildId: string, by: string, reason: string): boolean {
  const r = getDb().prepare(`UPDATE cases SET removed_by=?, removed_reason=?, removed_at=? WHERE case_id=? AND guild_id=? AND removed_at IS NULL`).run(by, reason, Date.now(), caseId, guildId);
  return r.changes > 0;
}
export function clearWarnings(guildId: string, userId: string, by: string, reason: string): number {
  const r = getDb().prepare(`UPDATE cases SET removed_by=?, removed_reason=?, removed_at=? WHERE guild_id=? AND target_user_id=? AND action='WARN' AND removed_at IS NULL`).run(by, reason, Date.now(), guildId, userId);
  return r.changes;
}
export function audit(guildId: string | null, actorId: string, action: string, result: string, opts: { targetId?: string; caseId?: string; detail?: string } = {}): void {
  getDb().prepare(`INSERT INTO audit_logs (guild_id,actor_id,target_id,action,result,case_id,detail,created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run(guildId, actorId, opts.targetId ?? null, action, result, opts.caseId ?? null, opts.detail ?? null, Date.now());
}
export function getAudit(guildId: string, limit = 20): { id: number; actor_id: string; target_id: string | null; action: string; result: string; case_id: string | null; detail: string | null; created_at: number }[] {
  return getDb().prepare(`SELECT id,actor_id,target_id,action,result,case_id,detail,created_at FROM audit_logs WHERE guild_id=? ORDER BY created_at DESC LIMIT ?`).all(guildId, limit) as never;
}
export function getGuildConfig(guildId: string): { guild_id: string; log_channel_id: string | null } | undefined {
  return getDb().prepare(`SELECT * FROM guild_config WHERE guild_id=?`).get(guildId) as never;
}
export function setLogChannel(guildId: string, channelId: string | null): void {
  const db = getDb(); const now = Date.now();
  db.prepare(`INSERT INTO guild_config (guild_id,log_channel_id,created_at,updated_at) VALUES (?,?,?,?) ON CONFLICT(guild_id) DO UPDATE SET log_channel_id=excluded.log_channel_id, updated_at=excluded.updated_at`).run(guildId, channelId, now, now);
}
