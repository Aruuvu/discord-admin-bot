import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../core/types';
import { setLogChannel, getGuildConfig, getAudit, audit } from '../database/repositories';
const logs: BotCommand = {
  requiredAccess: 'administrator',
  data: new SlashCommandBuilder().setName('logs').setDescription('Configure and view audit logging.')
    .addSubcommand(s => s.setName('setup').setDescription('Set the audit log channel.').addChannelOption(o => o.setName('channel').setDescription('Log channel').setRequired(true)))
    .addSubcommand(s => s.setName('disable').setDescription('Disable audit logging to a channel.'))
    .addSubcommand(s => s.setName('view').setDescription('View recent audit log entries.')),
  execute: async (i) => {
    const sub = i.options.getSubcommand();
    if (sub === 'setup') { const ch = i.options.getChannel('channel', true); setLogChannel(i.guildId!, ch.id); audit(i.guildId, i.user.id, 'LOGS_SETUP', 'success', { detail: `channel=${ch.id}` }); await i.reply({ content: `Audit log channel set to <#${ch.id}>.`, ephemeral: true }); return; }
    if (sub === 'disable') { setLogChannel(i.guildId!, null); audit(i.guildId, i.user.id, 'LOGS_DISABLE', 'success'); await i.reply({ content: 'Audit logging to a channel is disabled. Records are still kept in the database.', ephemeral: true }); return; }
    const rows = getAudit(i.guildId!, 20); const cfg = getGuildConfig(i.guildId!);
    const emb = new EmbedBuilder().setTitle('Recent audit log').setDescription(`Log channel: ${cfg?.log_channel_id ? `<#${cfg.log_channel_id}>` : 'not set'}\n\n` + (rows.length ? rows.map(r => `<t:${Math.floor(r.created_at / 1000)}:f> • **${r.action}** • ${r.result} • by <@${r.actor_id}>${r.target_id ? ` • target <@${r.target_id}>` : ''}${r.case_id ? ` • \`${r.case_id}\`` : ''}`).join('\n') : 'No audit entries yet.')).setColor(0x5865f2);
    await i.reply({ embeds: [emb], ephemeral: true });
  },
};
export const logCommands: BotCommand[] = [logs];
