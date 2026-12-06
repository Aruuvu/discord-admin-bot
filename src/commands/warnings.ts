import { SlashCommandBuilder, EmbedBuilder, type ChatInputCommandInteraction } from 'discord.js';
import type { BotCommand } from '../core/types';
import { getWarningsForUser, getCase, removeCase, clearWarnings, audit } from '../database/repositories';
import { askConfirmation } from '../utils/confirm';
const warnings: BotCommand = {
  requiredAccess: 'moderator',
  data: new SlashCommandBuilder().setName('warnings').setDescription('Manage member warnings.')
    .addSubcommand(s => s.setName('view').setDescription('View a user’s warnings.').addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove a warning by case ID.').addStringOption(o => o.setName('case_id').setDescription('Case ID').setRequired(true)).addStringOption(o => o.setName('reason').setDescription('Reason for removal').setRequired(true)))
    .addSubcommand(s => s.setName('clear').setDescription('Clear all warnings for a user.').addUserOption(o => o.setName('user').setDescription('User').setRequired(true)).addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true))),
  execute: async (i) => {
    const sub = i.options.getSubcommand();
    if (sub === 'view') {
      const user = i.options.getUser('user', true); const rows = getWarningsForUser(i.guildId!, user.id);
      const emb = new EmbedBuilder().setTitle(`Warnings — ${user.tag}`).setDescription(rows.length ? rows.map(r => `\`${r.case_id}\` • <t:${Math.floor(r.created_at / 1000)}:f>\n${r.reason} — by <@${r.moderator_user_id}>`).join('\n\n') : 'No active warnings.').setColor(0xf1c40f);
      await i.reply({ embeds: [emb], ephemeral: true }); return;
    }
    if (sub === 'remove') {
      const caseId = i.options.getString('case_id', true); const reason = i.options.getString('reason', true);
      const c = getCase(caseId, i.guildId!);
      if (!c || c.action !== 'WARN') { await i.reply({ content: 'No warning found with that case ID in this server.', ephemeral: true }); return; }
      const ok = removeCase(caseId, i.guildId!, i.user.id, reason);
      audit(i.guildId, i.user.id, 'WARNING_REMOVE', ok ? 'success' : 'failed', { caseId, detail: reason });
      await i.reply({ content: ok ? `Warning \`${caseId}\` removed.` : 'That warning was already removed.', ephemeral: true }); return;
    }
    // clear — confirmation required
    const user = i.options.getUser('user', true); const reason = i.options.getString('reason', true);
    await askConfirmation(i, `Clear **all** warnings for **${user.tag}**?\nReason: ${reason}\nAn audit record of this clear will be preserved.`, { kind: 'warnings-clear', guildId: i.guildId!, actorId: i.user.id, targetId: user.id, reason });
  },
};
export const warningCommands: BotCommand[] = [warnings];
export { clearWarnings };
