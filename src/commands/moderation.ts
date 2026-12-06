import { SlashCommandBuilder, PermissionFlagsBits, type ChatInputCommandInteraction, type GuildMember } from 'discord.js';
import type { BotCommand } from '../core/types';
import { canModerate, botCanModerate, hasAccess } from '../services/permission-service';
import { parseDuration, formatDuration, isValidTimeout, MAX_DELETE_MESSAGE_SECONDS } from '../utils/duration';
import { askConfirmation } from '../utils/confirm';
import { audit } from '../database/repositories';
import { logError } from '../utils/errors';
async function getTarget(interaction: ChatInputCommandInteraction): Promise<GuildMember | null> {
  const user = interaction.options.getUser('user', true);
  try { return await interaction.guild!.members.fetch(user.id); } catch { return null; }
}
function needMod(interaction: ChatInputCommandInteraction): boolean { return hasAccess(interaction.member as GuildMember, 'moderator'); }
async function precheck(interaction: ChatInputCommandInteraction, target: GuildMember | null): Promise<boolean> {
  if (!interaction.guild || !interaction.member) return false;
  if (!target) { await interaction.reply({ content: 'That member is not in this server.', ephemeral: true }); return false; }
  const actor = interaction.member as GuildMember;
  const c = canModerate(actor, target); if (!c.ok) { await interaction.reply({ content: c.reason!, ephemeral: true }); return false; }
  const bot = interaction.guild.members.me!; const b = botCanModerate(bot, target);
  if (!b.ok) { await interaction.reply({ content: b.reason!, ephemeral: true }); return false; }
  return true;
}
const ban: BotCommand = {
  requiredAccess: 'moderator',
  data: new SlashCommandBuilder().setName('ban').setDescription('Ban a member from the server.')
    .addUserOption(o => o.setName('user').setDescription('Member to ban').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the ban').setRequired(true).setMaxLength(512))
    .addIntegerOption(o => o.setName('delete_message_seconds').setDescription('Seconds of message history to delete (0-604800)').setMinValue(0).setMaxValue(MAX_DELETE_MESSAGE_SECONDS)),
  execute: async (i) => {
    const target = await getTarget(i); if (!await precheck(i, target)) return;
    if (!i.guild!.members.me!.permissions.has(PermissionFlagsBits.BanMembers)) { await i.reply({ content: 'I need the Ban Members permission.', ephemeral: true }); return; }
    const reason = i.options.getString('reason', true);
    const del = i.options.getInteger('delete_message_seconds') ?? 0;
    await askConfirmation(i, `Ban **${target!.user.tag}**?\nReason: ${reason}\nDelete message history: ${del}s`, { kind: 'ban', guildId: i.guildId!, actorId: i.user.id, targetId: target!.id, reason, deleteMessageSeconds: del });
  },
};
const kick: BotCommand = {
  requiredAccess: 'moderator',
  data: new SlashCommandBuilder().setName('kick').setDescription('Kick a member from the server.')
    .addUserOption(o => o.setName('user').setDescription('Member to kick').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the kick').setRequired(true).setMaxLength(512)),
  execute: async (i) => {
    const target = await getTarget(i); if (!await precheck(i, target)) return;
    if (!i.guild!.members.me!.permissions.has(PermissionFlagsBits.KickMembers)) { await i.reply({ content: 'I need the Kick Members permission.', ephemeral: true }); return; }
    await askConfirmation(i, `Kick **${target!.user.tag}**?\nReason: ${i.options.getString('reason', true)}`, { kind: 'kick', guildId: i.guildId!, actorId: i.user.id, targetId: target!.id, reason: i.options.getString('reason', true) });
  },
};
const warn: BotCommand = {
  requiredAccess: 'moderator',
  data: new SlashCommandBuilder().setName('warn').setDescription('Give a member a persistent warning.')
    .addUserOption(o => o.setName('user').setDescription('Member to warn').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the warning').setRequired(true).setMaxLength(512)),
  execute: async (i) => {
    const target = await getTarget(i); if (!await precheck(i, target)) return;
    await askConfirmation(i, `Warn **${target!.user.tag}**?\nReason: ${i.options.getString('reason', true)}`, { kind: 'warn', guildId: i.guildId!, actorId: i.user.id, targetId: target!.id, reason: i.options.getString('reason', true) });
  },
};
const timeout: BotCommand = {
  requiredAccess: 'moderator',
  data: new SlashCommandBuilder().setName('timeout').setDescription('Timeout a member.')
    .addUserOption(o => o.setName('user').setDescription('Member to timeout').setRequired(true))
    .addStringOption(o => o.setName('duration').setDescription('Duration, e.g. 10m, 1h, 7d (max 28d)').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the timeout').setRequired(true).setMaxLength(512)),
  execute: async (i) => {
    const target = await getTarget(i); if (!await precheck(i, target)) return;
    const secs = parseDuration(i.options.getString('duration', true));
    if (secs === null || !isValidTimeout(secs)) { await i.reply({ content: 'Invalid duration. Use e.g. 10m, 1h, 7d — greater than 0 and at most 28 days.', ephemeral: true }); return; }
    if (!i.guild!.members.me!.permissions.has(PermissionFlagsBits.ModerateMembers)) { await i.reply({ content: 'I need the Timeout Members permission.', ephemeral: true }); return; }
    await askConfirmation(i, `Timeout **${target!.user.tag}** for **${formatDuration(secs)}** (${secs}s)?\nReason: ${i.options.getString('reason', true)}`, { kind: 'timeout', guildId: i.guildId!, actorId: i.user.id, targetId: target!.id, reason: i.options.getString('reason', true), durationSeconds: secs });
  },
};
const purge: BotCommand = {
  requiredAccess: 'moderator',
  data: new SlashCommandBuilder().setName('purge').setDescription('Bulk-delete recent messages.')
    .addIntegerOption(o => o.setName('amount').setDescription('Messages to delete (1-100)').setRequired(true).setMinValue(1).setMaxValue(100))
    .addChannelOption(o => o.setName('channel').setDescription('Channel to purge (default: current)')),
  execute: async (i) => {
    const amount = i.options.getInteger('amount', true);
    const channel = i.options.getChannel('channel') ?? i.channel;
    if (!channel || !('bulkDelete' in channel)) { await i.reply({ content: 'That channel does not support bulk delete.', ephemeral: true }); return; }
    if (amount > 20) { await askConfirmation(i, `Delete **${amount}** messages in <#${channel.id}>? Messages older than 14 days cannot be bulk-deleted by Discord and will be skipped.`, { kind: 'purge', guildId: i.guildId!, actorId: i.user.id, channelId: channel.id, amount }); return; }
    try { const deleted = await (channel as import('discord.js').TextChannel).bulkDelete(amount, true); audit(i.guildId, i.user.id, 'PURGE', 'success', { detail: `channel=${channel.id} requested=${amount} deleted=${deleted.size}` }); await i.reply({ content: `Deleted ${deleted.size} message(s). Messages older than 14 days cannot be bulk-deleted.`, ephemeral: true }); }
    catch (e) { logError('purge', e); await i.reply({ content: 'Could not purge messages. I need Manage Messages permission and messages must be under 14 days old.', ephemeral: true }); }
  },
};
const slowmode: BotCommand = {
  requiredAccess: 'moderator',
  data: new SlashCommandBuilder().setName('slowmode').setDescription('Set slowmode for a channel.')
    .addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true))
    .addIntegerOption(o => o.setName('seconds').setDescription('Slowmode in seconds (0-21600)').setRequired(true).setMinValue(0).setMaxValue(21600)),
  execute: async (i) => {
    const ch = i.options.getChannel('channel', true); const secs = i.options.getInteger('seconds', true);
    if (!('setRateLimitPerUser' in ch)) { await i.reply({ content: 'Slowmode is not supported in that channel type.', ephemeral: true }); return; }
    try { await (ch as import('discord.js').TextChannel).setRateLimitPerUser(secs, 'Slowmode set via bot'); audit(i.guildId, i.user.id, 'SLOWMODE', 'success', { detail: `channel=${ch.id} seconds=${secs}` }); await i.reply({ content: `Slowmode for <#${ch.id}> set to ${secs}s.`, ephemeral: true }); }
    catch (e) { logError('slowmode', e); await i.reply({ content: 'Could not set slowmode. I need Manage Channels permission.', ephemeral: true }); }
  },
};
const lock: BotCommand = {
  requiredAccess: 'moderator',
  data: new SlashCommandBuilder().setName('lock').setDescription('Prevent @everyone from sending messages in a channel.')
    .addChannelOption(o => o.setName('channel').setDescription('Channel to lock').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true).setMaxLength(512)),
  execute: async (i) => {
    const ch = i.options.getChannel('channel', true);
    if (!('permissionOverwrites' in ch)) { await i.reply({ content: 'That channel type cannot be locked.', ephemeral: true }); return; }
    const tc = ch as import('discord.js').TextChannel;
    const everyone = i.guild!.roles.everyone;
    const existing = tc.permissionOverwrites.cache.get(everyone.id);
    const prev = existing?.allow.has(PermissionFlagsBits.SendMessages) ? 1 : existing?.deny.has(PermissionFlagsBits.SendMessages) ? 0 : null;
    const { getDb } = await import('../database/connection');
    getDb().prepare(`INSERT INTO lock_states (guild_id,channel_id,everyone_send_messages,locked_by,locked_at,reason) VALUES (?,?,?,?,?,?) ON CONFLICT(guild_id,channel_id) DO UPDATE SET everyone_send_messages=excluded.everyone_send_messages, locked_by=excluded.locked_by, locked_at=excluded.locked_at, reason=excluded.reason`).run(i.guildId, ch.id, prev, i.user.id, Date.now(), i.options.getString('reason', true));
    try { await tc.permissionOverwrites.edit(everyone, { SendMessages: false }, { reason: i.options.getString('reason', true) }); audit(i.guildId, i.user.id, 'LOCK', 'success', { detail: `channel=${ch.id}` }); await i.reply({ content: `Locked <#${ch.id}>. Previous @everyone SendMessages state was saved for /unlock.`, ephemeral: true }); }
    catch (e) { logError('lock', e); await i.reply({ content: 'Could not lock the channel. I need Manage Roles / Manage Channels permission.', ephemeral: true }); }
  },
};
const unlock: BotCommand = {
  requiredAccess: 'moderator',
  data: new SlashCommandBuilder().setName('unlock').setDescription('Restore a channel locked with /lock.')
    .addChannelOption(o => o.setName('channel').setDescription('Channel to unlock').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true).setMaxLength(512)),
  execute: async (i) => {
    const ch = i.options.getChannel('channel', true);
    if (!('permissionOverwrites' in ch)) { await i.reply({ content: 'That channel type cannot be unlocked.', ephemeral: true }); return; }
    const { getDb } = await import('../database/connection');
    const row = getDb().prepare(`SELECT everyone_send_messages FROM lock_states WHERE guild_id=? AND channel_id=?`).get(i.guildId, ch.id) as { everyone_send_messages: number | null } | undefined;
    if (!row) { await i.reply({ content: 'No saved lock state exists for this channel, so I cannot safely infer the previous permissions. I will not overwrite permissions blindly. Ask an administrator to set the @everyone permissions manually.', ephemeral: true }); return; }
    const tc = ch as import('discord.js').TextChannel; const everyone = i.guild!.roles.everyone;
    try {
      if (row.everyone_send_messages === null) await tc.permissionOverwrites.delete(everyone, 'Unlock via bot');
      else await tc.permissionOverwrites.edit(everyone, { SendMessages: row.everyone_send_messages === 1 }, { reason: i.options.getString('reason', true) });
      getDb().prepare(`DELETE FROM lock_states WHERE guild_id=? AND channel_id=?`).run(i.guildId, ch.id);
      audit(i.guildId, i.user.id, 'UNLOCK', 'success', { detail: `channel=${ch.id}` });
      await i.reply({ content: `Unlocked <#${ch.id}> and restored the saved @everyone permission state.`, ephemeral: true });
    } catch (e) { logError('unlock', e); await i.reply({ content: 'Could not unlock the channel.', ephemeral: true }); }
  },
};
export const moderationCommands: BotCommand[] = [ban, kick, warn, timeout, purge, slowmode, lock, unlock];
export { needMod };
