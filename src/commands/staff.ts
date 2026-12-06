import { SlashCommandBuilder } from 'discord.js';
import type { BotCommand } from '../core/types';
import { getDb } from '../database/connection';
import { audit } from '../database/repositories';
// Matches spec exactly: /staff setup, /staff permissions view|set|remove
const staff: BotCommand = {
  requiredAccess: 'server_owner',
  data: new SlashCommandBuilder().setName('staff').setDescription('Configure staff roles.')
    .addSubcommand(s => s.setName('setup').setDescription('Set the moderator role.').addRoleOption(o => o.setName('moderator_role').setDescription('Moderator role').setRequired(true)))
    .addSubcommandGroup(g => g.setName('permissions').setDescription('Manage staff permissions.')
      .addSubcommand(s => s.setName('view').setDescription('View staff permissions.'))
      .addSubcommand(s => s.setName('set').setDescription('Set a role’s access level.').addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)).addStringOption(o => o.setName('access').setDescription('Access level').setRequired(true).addChoices({ name: 'moderator', value: 'moderator' }, { name: 'administrator', value: 'administrator' })))
      .addSubcommand(s => s.setName('remove').setDescription('Remove a role’s staff access.').addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)))),
  execute: async (i) => {
    const db = getDb(); const group = i.options.getSubcommandGroup(false); const sub = i.options.getSubcommand();
    if (sub === 'setup') {
      const role = i.options.getRole('moderator_role', true);
      db.prepare(`INSERT INTO staff_roles (guild_id,role_id,access,created_by,created_at) VALUES (?,?,?,?,?) ON CONFLICT(guild_id,role_id) DO UPDATE SET access=excluded.access`).run(i.guildId, role.id, 'moderator', i.user.id, Date.now());
      audit(i.guildId, i.user.id, 'STAFF_SET', 'success', { detail: `role=${role.id} access=moderator` });
      await i.reply({ content: `Role <@&${role.id}> now has **moderator** access.`, ephemeral: true }); return;
    }
    if (group === 'permissions' && sub === 'view') {
      const rows = db.prepare(`SELECT role_id, access FROM staff_roles WHERE guild_id=?`).all(i.guildId) as { role_id: string; access: string }[];
      await i.reply({ content: rows.length ? rows.map(r => `<@&${r.role_id}> — **${r.access}**`).join('\n') : 'No staff roles configured. Use /staff setup to add a moderator role.', ephemeral: true }); return;
    }
    if (group === 'permissions' && sub === 'set') {
      const role = i.options.getRole('role', true); const access = i.options.getString('access', true);
      db.prepare(`INSERT INTO staff_roles (guild_id,role_id,access,created_by,created_at) VALUES (?,?,?,?,?) ON CONFLICT(guild_id,role_id) DO UPDATE SET access=excluded.access`).run(i.guildId, role.id, access, i.user.id, Date.now());
      audit(i.guildId, i.user.id, 'STAFF_SET', 'success', { detail: `role=${role.id} access=${access}` });
      await i.reply({ content: `Role <@&${role.id}> now has **${access}** access.`, ephemeral: true }); return;
    }
    if (group === 'permissions' && sub === 'remove') {
      const role = i.options.getRole('role', true);
      db.prepare(`DELETE FROM staff_roles WHERE guild_id=? AND role_id=?`).run(i.guildId, role.id);
      audit(i.guildId, i.user.id, 'STAFF_REMOVE', 'success', { detail: `role=${role.id}` });
      await i.reply({ content: `Removed staff access for <@&${role.id}>. The Server Owner always retains access.`, ephemeral: true }); return;
    }
  },
};
export const staffCommands: BotCommand[] = [staff];
