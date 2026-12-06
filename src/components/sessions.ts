import type { EmbedData } from 'discord.js';
export interface EmbedSession { guildId: string; userId: string; embed: Record<string, unknown>; channelId?: string; messageId?: string; updatedAt: number; }
export interface ComponentsSession { guildId: string; userId: string; blocks: { type: string; text?: string; url?: string }[]; channelId?: string; messageId?: string; updatedAt: number; }
export const embedSessions = new Map<string, EmbedSession>();
export const componentsSessions = new Map<string, ComponentsSession>();
export function sessionKey(guildId: string, userId: string): string { return `${guildId}:${userId}`; }
export function getEmbedSession(guildId: string, userId: string): EmbedSession {
  const k = sessionKey(guildId, userId);
  let s = embedSessions.get(k);
  if (!s) { s = { guildId, userId, embed: { title: '', description: '', color: 0x5865f2, fields: [] }, updatedAt: Date.now() }; embedSessions.set(k, s); }
  return s;
}
export function getComponentsSession(guildId: string, userId: string): ComponentsSession {
  const k = sessionKey(guildId, userId);
  let s = componentsSessions.get(k);
  if (!s) { s = { guildId, userId, blocks: [], updatedAt: Date.now() }; componentsSessions.set(k, s); }
  return s;
}
