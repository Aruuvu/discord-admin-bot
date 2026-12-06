import { ActivityType, Client, PresenceStatusData } from 'discord.js';
import { getDb } from '../database/connection';
export const ACTIVITY_MAP: Record<string, ActivityType> = { playing: ActivityType.Playing, streaming: ActivityType.Streaming, listening: ActivityType.Listening, watching: ActivityType.Watching, competing: ActivityType.Competing };
export interface PresenceConfig { status: string; activityType: string; activityText: string; streamingUrl: string | null; details?: string; state?: string; largeImage?: string | null; largeText?: string | null; smallImage?: string | null; smallText?: string | null; }
export function getSavedPresence(): PresenceConfig | undefined {
  const row = getDb().prepare(`SELECT status, activity_type AS activityType, activity_text AS activityText, streaming_url AS streamingUrl, details, state, large_image AS largeImage, large_text AS largeText, small_image AS smallImage, small_text AS smallText FROM presence_config WHERE id=1`).get() as Record<string, unknown> | undefined;
  if (!row) return undefined;
  return { status: row.status as string, activityType: row.activityType as string, activityText: (row.activityText as string) || '', streamingUrl: (row.streamingUrl as string) || null, details: (row.details as string) || '', state: (row.state as string) || '', largeImage: (row.largeImage as string) || null, largeText: (row.largeText as string) || null, smallImage: (row.smallImage as string) || null, smallText: (row.smallText as string) || null };
}
export function savePresence(p: PresenceConfig): void {
  getDb().prepare(`INSERT INTO presence_config (id,status,activity_type,activity_text,streaming_url,details,state,large_image,large_text,small_image,small_text,updated_at) VALUES (1,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status, activity_type=excluded.activity_type, activity_text=excluded.activity_text, streaming_url=excluded.streaming_url, details=excluded.details, state=excluded.state, large_image=excluded.large_image, large_text=excluded.large_text, small_image=excluded.small_image, small_text=excluded.small_text, updated_at=excluded.updated_at`)
    .run(p.status, p.activityType, p.activityText, p.streamingUrl, p.details || '', p.state || '', p.largeImage || null, p.largeText || null, p.smallImage || null, p.smallText || null, Date.now());
}
export function applyPresence(client: Client, p: PresenceConfig): void {
  // Plain name+type alone is text-only in Discord. An icon only appears
  // when Discord recognises the game name, or when this is a Rich Presence
  // activity with applicationId + uploaded Art Assets (see README).
  // largeImage/smallImage are asset keys uploaded in Developer Portal >
  // Rich Presence > Art Assets, or an external image URL.
  const hasAssets = Boolean(p.largeImage || p.smallImage);
  const activity = p.activityType === 'none' || !p.activityText ? undefined
    : { name: p.activityText, type: ACTIVITY_MAP[p.activityType] ?? ActivityType.Playing, ...(p.activityType === 'streaming' && p.streamingUrl ? { url: p.streamingUrl } : {}), ...(p.details ? { details: p.details } : {}), ...(p.state ? { state: p.state } : {}), ...(hasAssets && client.user?.id ? { applicationId: client.user.id, assets: { ...(p.largeImage ? { largeImage: p.largeImage } : {}), ...(p.largeText ? { largeText: p.largeText } : {}), ...(p.smallImage ? { smallImage: p.smallImage } : {}), ...(p.smallText ? { smallText: p.smallText } : {}) } } : {}) };
  client.user?.setPresence({ status: p.status as PresenceStatusData, activities: activity ? [activity] : [] });
}
export function defaultPresence(): PresenceConfig {
  return { status: process.env.DEFAULT_STATUS || 'online', activityType: process.env.DEFAULT_ACTIVITY_TYPE || 'playing', activityText: process.env.DEFAULT_ACTIVITY_TEXT || '', streamingUrl: null, details: '', state: '', largeImage: null, largeText: null, smallImage: null, smallText: null };
}
