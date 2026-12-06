import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../core/types';
import { getCase, getCasesForUser } from '../database/repositories';
const modhistory: BotCommand = {
  requiredAccess: 'moderator',
  data: new SlashCommandBuilder().setName('modhistory').setDescription('View a user’s moderation history in this server.').addUserOption(o => o.setName('user').setDescription('User').setRequired(true)),
  execute: async (i) => {
    const user = i.options.getUser('user', true); const rows = getCasesForUser(i.guildId!, user.id, 25);
    const emb = new EmbedBuilder().setTitle(`Moderation history — ${user.tag}`).setDescription(rows.length ? rows.map(r => `\`${r.case_id}\` • **${r.action}** • <t:${Math.floor(r.created_at / 1000)}:d>\n${r.reason}${r.removed_at ? ' • *(removed)*' : ''}`).join('\n\n') : 'No moderation history in this server.').setColor(0x5865f2);
    await i.reply({ embeds: [emb], ephemeral: true });
  },
};
const caseCmd: BotCommand = {
  requiredAccess: 'moderator',
  data: new SlashCommandBuilder().setName('case').setDescription('View a moderation case.')
    .addSubcommand(s => s.setName('view').setDescription('View one case by ID.').addStringOption(o => o.setName('case_id').setDescription('Case ID').setRequired(true))),
  execute: async (i) => {
    const id = i.options.getString('case_id', true); const c = getCase(id, i.guildId!);
    if (!c) { await i.reply({ content: 'No case found with that ID in this server.', ephemeral: true }); return; }
    const emb = new EmbedBuilder().setTitle(`Case ${c.case_id}`).addFields(
      { name: 'Action', value: c.action, inline: true }, { name: 'Target', value: `<@${c.target_user_id}>`, inline: true },
      { name: 'Moderator', value: `<@${c.moderator_user_id}>`, inline: true },
      { name: 'Reason', value: c.reason }, { name: 'Created', value: `<t:${Math.floor(c.created_at / 1000)}:F>` },
      { name: 'DM status', value: c.dm_status, inline: true }, { name: 'Result', value: c.result, inline: true },
      ...(c.duration_seconds ? [{ name: 'Duration', value: `${c.duration_seconds}s`, inline: true }] : []),
      ...(c.removed_at ? [{ name: 'Removed', value: `by <@${c.removed_by}> — ${c.removed_reason || ''}` }] : []),
    ).setColor(0x5865f2);
    await i.reply({ embeds: [emb], ephemeral: true });
  },
};
export const caseCommands: BotCommand[] = [modhistory, caseCmd];
