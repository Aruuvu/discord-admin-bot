import { GuildMember, PermissionsBitField } from 'discord.js';
import { getDb } from '../database/connection';
export type AccessLevel = 'bot_owner' | 'server_owner' | 'administrator' | 'moderator' | 'regular';
export type RequiredAccess = 'moderator' | 'administrator' | 'server_owner' | 'bot_owner';
const RANK: Record<AccessLevel, number> = { regular: 0, moderator: 1, administrator: 2, server_owner: 3, bot_owner: 4 };
export function getBotOwnerId(): string { return process.env.BOT_OWNER_ID || ''; }
export function getAccessLevel(member: GuildMember): AccessLevel {
  if (member.id === getBotOwnerId()) return 'bot_owner';
  if (member.guild.ownerId === member.id) return 'server_owner';
  if (member.permissions.has(PermissionsBitField.Flags.Administrator)) return 'administrator';
  const rows = getDb().prepare(`SELECT role_id, access FROM staff_roles WHERE guild_id=?`).all(member.guild.id) as { role_id: string; access: string }[];
  const roles = new Set(member.roles.cache.keys());
  let level: AccessLevel = 'regular';
  for (const r of rows) if (roles.has(r.role_id)) {
    if (r.access === 'administrator') return 'administrator';
    if (r.access === 'moderator') level = 'moderator';
  }
  return level;
}
export function hasAccess(member: GuildMember, required: RequiredAccess): boolean {
  const level = getAccessLevel(member);
  // Bot owner still needs server checks for server actions unless explicitly global;
  // for this bot, bot owner passes server-level gates (they are trusted) except where noted.
  return RANK[level] >= RANK[required];
}
/** Can actor moderate target? Server Owner > everyone; bot owner > everyone; otherwise role hierarchy. */
export function canModerate(actor: GuildMember, target: GuildMember): { ok: boolean; reason?: string } {
  if (target.id === actor.guild.ownerId) return { ok: false, reason: 'You cannot moderate the Server Owner.' };
  if (target.id === actor.id) return { ok: false, reason: 'You cannot moderate yourself.' };
  if (actor.id === actor.guild.ownerId || actor.id === getBotOwnerId()) return { ok: true };
  if (actor.roles.highest.comparePositionTo(target.roles.highest) <= 0) return { ok: false, reason: 'The target has an equal or higher role than you.' };
  return { ok: true };
}
export function botCanModerate(botMember: GuildMember, target: GuildMember): { ok: boolean; reason?: string } {
  if (target.id === botMember.guild.ownerId) return { ok: false, reason: 'The bot cannot moderate the Server Owner.' };
  if (botMember.roles.highest.comparePositionTo(target.roles.highest) <= 0) return { ok: false, reason: 'My highest role is not above the target’s highest role. Move my role higher.' };
  return { ok: true };
}
