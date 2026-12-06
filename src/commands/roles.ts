import { SlashCommandBuilder, PermissionFlagsBits, type GuildMember } from 'discord.js';
import type { BotCommand } from '../core/types';
import { audit } from '../database/repositories';
const role: BotCommand = {
  requiredAccess: 'administrator',
  data: new SlashCommandBuilder().setName('role').setDescription('Manage member roles.')
    .addSubcommand(s => s.setName('add').setDescription('Add a role to a member.').addUserOption(o => o.setName('user').setDescription('Member').setRequired(true)).addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove a role from a member.').addUserOption(o => o.setName('user').setDescription('Member').setRequired(true)).addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true))),
  execute: async (i) => {
    const sub = i.options.getSubcommand(); const user = i.options.getUser('user', true); const roleOpt = i.options.getRole('role', true);
    const bot = i.guild!.members.me!;
    if (!bot.permissions.has(PermissionFlagsBits.ManageRoles)) { await i.reply({ content: 'I need the Manage Roles permission.', ephemeral: true }); return; }
    const member = await i.guild!.members.fetch(user.id).catch(() => null);
    if (!member) { await i.reply({ content: 'That member is not in this server.', ephemeral: true }); return; }
    const roleObj = i.guild!.roles.cache.get(roleOpt.id)!;
    if (bot.roles.highest.comparePositionTo(roleObj) <= 0) { await i.reply({ content: 'My highest role is not above that role, so I cannot manage it.', ephemeral: true }); return; }
    if ((i.member as GuildMember).roles.highest.comparePositionTo(roleObj) <= 0 && i.guild!.ownerId !== i.user.id) { await i.reply({ content: 'That role is equal to or higher than your highest role.', ephemeral: true }); return; }
    try {
      if (sub === 'add') await member.roles.add(roleObj, `Role added by ${i.user.tag}`); else await member.roles.remove(roleObj, `Role removed by ${i.user.tag}`);
      audit(i.guildId, i.user.id, sub === 'add' ? 'ROLE_ADD' : 'ROLE_REMOVE', 'success', { targetId: user.id, detail: `role=${roleObj.id}` });
      await i.reply({ content: `${sub === 'add' ? 'Added' : 'Removed'} role <@&${roleObj.id}> ${sub === 'add' ? 'to' : 'from'} <@${user.id}>.`, ephemeral: true });
    } catch { await i.reply({ content: 'Could not change that role.', ephemeral: true }); }
  },
};
export const roleCommands: BotCommand[] = [role];
