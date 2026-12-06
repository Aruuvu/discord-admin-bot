import { ActivityType, Client, PresenceStatusData } from 'discord.js';
import { getDb } from '../database/connection';
export const ACTIVITY_MAP: Record<string, ActivityType> = { playing: ActivityType.Playing, streaming: ActivityType.Streaming, listening: ActivityType.Listening, watching: ActivityType.Watching, competing: ActivityType.Competing };
// Plain presence only: status, activity type, activity text, streaming URL.
// NOTE: the presence_config table still has dormant Rich Presence columns
// (details, state, large_image, large_text, small_image, small_text) from
// schema v2. They are intentionally left in place (not dropped) so the
// Railway database does not need a downgrade migration, and are unused.
export interface PresenceConfig { status: string; activityType: string; activityText: string; streamingUrl: string | null; }
export function getSavedPresence(): PresenceConfig | undefined {
  return getDb().prepare(`SELECT status, activity_type AS activityType, activity_text AS activityText, streaming_url AS streamingUrl FROM presence_config WHERE id=1`).get() as PresenceConfig | undefined;
}
export function savePresence(p: PresenceConfig): void {
  getDb().prepare(`INSERT INTO presence_config (id,status,activity_type,activity_text,streaming_url,updated_at) VALUES (1,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status, activity_type=excluded.activity_type, activity_text=excluded.activity_text, streaming_url=excluded.streaming_url, updated_at=excluded.updated_at`)
    .run(p.status, p.activityType, p.activityText, p.streamingUrl, Date.now());
}
export function applyPresence(client: Client, p: PresenceConfig): void {
  const activity = p.activityType === 'none' || !p.activityText ? undefined
    : { name: p.activityText, type: ACTIVITY_MAP[p.activityType] ?? ActivityType.Playing, ...(p.activityType === 'streaming' && p.streamingUrl ? { url: p.streamingUrl } : {}) };
  client.user?.setPresence({ status: p.status as PresenceStatusData, activities: activity ? [activity] : [] });
}
export function defaultPresence(): PresenceConfig {
  return { status: process.env.DEFAULT_STATUS || 'online', activityType: process.env.DEFAULT_ACTIVITY_TYPE || 'playing', activityText: process.env.DEFAULT_ACTIVITY_TEXT || '', streamingUrl: null };
}
