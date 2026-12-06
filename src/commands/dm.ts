import { SlashCommandBuilder } from 'discord.js';
import type { BotCommand } from '../core/types';
import { getDb } from '../database/connection';
import { audit } from '../database/repositories';
import { askConfirmation } from '../utils/confirm';
const dm: BotCommand = {
  requiredAccess: 'moderator',
  data: new SlashCommandBuilder().setName('dm').setDescription('Send a private message through the bot.')
    .addSubcommand(s => s.setName('send').setDescription('Send a DM to a user.').addUserOption(o => o.setName('user').setDescription('Recipient').setRequired(true)).addStringOption(o => o.setName('message').setDescription('Message text').setRequired(true).setMaxLength(2000)).addStringOption(o => o.setName('reason').setDescription('Internal audit reason (not sent to recipient)').setMaxLength(512))),
  execute: async (i) => {
    const user = i.options.getUser('user', true); const text = i.options.getString('message', true); const reason = i.options.getString('reason');
    const cooldown = Number(process.env.DM_COOLDOWN_SECONDS || 30);
    const row = getDb().prepare(`SELECT last_sent FROM dm_cooldowns WHERE guild_id=? AND moderator_id=?`).get(i.guildId, i.user.id) as { last_sent: number } | undefined;
    if (row && Date.now() - row.last_sent < cooldown * 1000) { await i.reply({ content: `Please wait ${Math.ceil((cooldown * 1000 - (Date.now() - row.last_sent)) / 1000)}s before sending another moderator DM (cooldown).`, ephemeral: true }); return; }
    await askConfirmation(i, `Send this DM to **${user.tag}**?\n\n> ${text.slice(0, 500)}${text.length > 500 ? '…' : ''}\n\nThe internal reason (if any) is audit-only and is not included in the message.`, { kind: 'dm-send', guildId: i.guildId!, actorId: i.user.id, targetId: user.id, dmText: text, reason: reason ?? undefined });
    audit(i.guildId, i.user.id, 'DM_SEND_REQUESTED', 'success', { targetId: user.id });
  },
};
export const dmCommands: BotCommand[] = [dm];
