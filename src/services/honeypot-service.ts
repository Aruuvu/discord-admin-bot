import { getDb } from '../database/connection';
export interface HoneypotConfig { guild_id: string; channel_id: string; enabled: number; punishment: string; timeout_seconds: number; threshold: number; escalation: string; reset_seconds: number; custom_reason: string; warn_first: number; dm_notify: number; dry_run: number; exempt_roles: string; exempt_users: string; }
export function getHoneypotConfig(guildId: string, channelId: string): HoneypotConfig | undefined {
  return getDb().prepare(`SELECT * FROM honeypot_config WHERE guild_id=? AND channel_id=?`).get(guildId, channelId) as HoneypotConfig | undefined;
}
export function listHoneypotConfigs(guildId: string): HoneypotConfig[] {
  return getDb().prepare(`SELECT * FROM honeypot_config WHERE guild_id=?`).all(guildId) as HoneypotConfig[];
}
export function upsertHoneypotConfig(c: HoneypotConfig): void {
  const db = getDb(); const now = Date.now();
  db.prepare(`INSERT INTO honeypot_config (guild_id,channel_id,enabled,punishment,timeout_seconds,threshold,escalation,reset_seconds,custom_reason,warn_first,dm_notify,dry_run,exempt_roles,exempt_users,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(guild_id,channel_id) DO UPDATE SET enabled=excluded.enabled,punishment=excluded.punishment,timeout_seconds=excluded.timeout_seconds,threshold=excluded.threshold,escalation=excluded.escalation,reset_seconds=excluded.reset_seconds,custom_reason=excluded.custom_reason,warn_first=excluded.warn_first,dm_notify=excluded.dm_notify,dry_run=excluded.dry_run,exempt_roles=excluded.exempt_roles,exempt_users=excluded.exempt_users,updated_at=excluded.updated_at`)
    .run(c.guild_id, c.channel_id, c.enabled, c.punishment, c.timeout_seconds, c.threshold, c.escalation, c.reset_seconds, c.custom_reason, c.warn_first, c.dm_notify, c.dry_run, c.exempt_roles, c.exempt_users, now, now);
}
/** Atomic increment; returns new count. Resets if last_seen is older than reset_seconds. */
export function incrementCount(guildId: string, channelId: string, userId: string, resetSeconds: number): number {
  const db = getDb(); const now = Date.now();
  const inc = db.transaction(() => {
    const row = db.prepare(`SELECT count,first_seen,last_seen FROM honeypot_counts WHERE guild_id=? AND channel_id=? AND user_id=?`).get(guildId, channelId, userId) as { count: number; first_seen: number; last_seen: number } | undefined;
    let count = 1; let firstSeen = now;
    if (row) { const expired = now - row.last_seen >= resetSeconds * 1000; count = expired ? 1 : row.count + 1; firstSeen = expired ? now : row.first_seen; }
    db.prepare(`INSERT INTO honeypot_counts (guild_id,channel_id,user_id,count,first_seen,last_seen) VALUES (?,?,?,?,?,?) ON CONFLICT(guild_id,channel_id,user_id) DO UPDATE SET count=excluded.count, first_seen=excluded.first_seen, last_seen=excluded.last_seen`).run(guildId, channelId, userId, count, firstSeen, now);
    return count;
  });
  return inc();
}
export function getCount(guildId: string, channelId: string, userId: string): number {
  const row = getDb().prepare(`SELECT count FROM honeypot_counts WHERE guild_id=? AND channel_id=? AND user_id=?`).get(guildId, channelId, userId) as { count: number } | undefined;
  return row?.count ?? 0;
}
export function resetCount(guildId: string, userId: string): number {
  return getDb().prepare(`DELETE FROM honeypot_counts WHERE guild_id=? AND user_id=?`).run(guildId, userId).changes;
}
export function alreadyProcessed(messageId: string): boolean {
  return !!getDb().prepare(`SELECT 1 FROM honeypot_events WHERE message_id=?`).get(messageId);
}
export function markProcessed(messageId: string, guildId: string, channelId: string, userId: string, action: string): void {
  getDb().prepare(`INSERT OR IGNORE INTO honeypot_events (message_id,guild_id,channel_id,user_id,created_at,action_taken) VALUES (?,?,?,?,?,?)`).run(messageId, guildId, channelId, userId, Date.now(), action);
}
export function parseJsonList(s: string): string[] { try { const v = JSON.parse(s); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } }
