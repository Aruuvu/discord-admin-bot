import { ActivityType, Client, PresenceStatusData } from 'discord.js';
export const ACTIVITY_MAP: Record<string, ActivityType> = { playing: ActivityType.Playing, streaming: ActivityType.Streaming, listening: ActivityType.Listening, watching: ActivityType.Watching, competing: ActivityType.Competing };
// Presence is env-only. There is no presence command and no DB-backed
// presence: change it by setting Railway Variables and redeploying/restarting.
// NOTE: the presence_config table still has dormant columns from schema v2
// (details, state, large_image, large_text, small_image, small_text).
// They are intentionally left in place (not dropped) so the Railway
// database does not need a downgrade migration, and are unused.
export interface PresenceConfig { status: string; activityType: string; activityText: string; streamingUrl: string | null; }
export function applyPresence(client: Client, p: PresenceConfig): void {
  const activity = p.activityType === 'none' || !p.activityText ? undefined
    : { name: p.activityText, type: ACTIVITY_MAP[p.activityType] ?? ActivityType.Playing, ...(p.activityType === 'streaming' && p.streamingUrl ? { url: p.streamingUrl } : {}) };
  client.user?.setPresence({ status: p.status as PresenceStatusData, activities: activity ? [activity] : [] });
}
export function defaultPresence(): PresenceConfig {
  return { status: process.env.DEFAULT_STATUS || 'online', activityType: process.env.DEFAULT_ACTIVITY_TYPE || 'playing', activityText: process.env.DEFAULT_ACTIVITY_TEXT || '', streamingUrl: process.env.DEFAULT_STREAMING_URL?.trim() || null };
}
