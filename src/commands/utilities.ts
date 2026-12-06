import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, version as discordJsVersion } from 'discord.js';
import type { BotCommand } from '../core/types';
const mk = (name: string, desc: string, access: 'administrator' | 'moderator', build: (b: SlashCommandBuilder) => unknown, exec: BotCommand['execute']): BotCommand => ({ requiredAccess: access, data: build(new SlashCommandBuilder().setName(name).setDescription(desc)) as BotCommand['data'], execute: exec });
export const utilityCommands: BotCommand[] = [
  mk('serverinfo', 'Show information about this server.', 'administrator', b => b, async (i) => {
    const g = i.guild!; const emb = new EmbedBuilder().setTitle(g.name).setThumbnail(g.iconURL()).addFields(
      { name: 'ID', value: g.id, inline: true }, { name: 'Owner', value: `<@${g.ownerId}>`, inline: true },
      { name: 'Members', value: String(g.memberCount), inline: true }, { name: 'Created', value: `<t:${Math.floor(g.createdTimestamp / 1000)}:F>` },
      { name: 'Channels', value: String(g.channels.cache.size), inline: true }, { name: 'Roles', value: String(g.roles.cache.size), inline: true },
      { name: 'Boosts', value: String(g.premiumSubscriptionCount ?? 0), inline: true }).setColor(0x5865f2);
    await i.reply({ embeds: [emb], ephemeral: true });
  }),
  mk('userinfo', 'Show information about a user.', 'administrator', b => b.addUserOption(o => o.setName('user').setDescription('User').setRequired(true)), async (i) => {
    const u = i.options.getUser('user', true); const m = await i.guild!.members.fetch(u.id).catch(() => null);
    const emb = new EmbedBuilder().setTitle(u.tag).setThumbnail(u.displayAvatarURL()).addFields(
      { name: 'ID', value: u.id, inline: true }, { name: 'Bot', value: String(u.bot), inline: true },
      { name: 'Account created', value: `<t:${Math.floor(u.createdTimestamp / 1000)}:F>` },
      ...(m ? [{ name: 'Joined server', value: `<t:${Math.floor((m.joinedTimestamp ?? 0) / 1000)}:F>` }, { name: 'Roles', value: m.roles.cache.map(r => r.name).join(', ').slice(0, 1024) || 'None' }] : [])).setColor(0x5865f2);
    await i.reply({ embeds: [emb], ephemeral: true });
  }),
  mk('roleinfo', 'Show information about a role.', 'administrator', b => b.addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)), async (i) => {
    const rOpt = i.options.getRole('role', true); const r = i.guild!.roles.cache.get(rOpt.id) ?? await i.guild!.roles.fetch(rOpt.id); if (!r) { await i.reply({ content: 'Role not found.', ephemeral: true }); return; } const emb = new EmbedBuilder().setTitle(`Role: ${r.name}`).addFields({ name: 'ID', value: r.id, inline: true }, { name: 'Color', value: r.hexColor, inline: true }, { name: 'Members', value: String(r.members.size), inline: true }, { name: 'Created', value: `<t:${Math.floor(r.createdTimestamp / 1000)}:F>` }, { name: 'Permissions', value: r.permissions.toArray().join(', ') || 'None' }).setColor(r.color || 0x5865f2);
    await i.reply({ embeds: [emb], ephemeral: true });
  }),
  mk('channelinfo', 'Show information about a channel.', 'administrator', b => b.addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)), async (i) => {
    const cOpt = i.options.getChannel('channel', true); const c = i.guild!.channels.cache.get(cOpt.id) ?? await i.guild!.channels.fetch(cOpt.id).catch(() => null); if (!c) { await i.reply({ content: 'Channel not found.', ephemeral: true }); return; } const emb = new EmbedBuilder().setTitle(`Channel: ${c.name}`).addFields({ name: 'ID', value: c.id, inline: true }, { name: 'Type', value: String(c.type), inline: true }, { name: 'Created', value: `<t:${Math.floor((c.createdTimestamp ?? Date.now()) / 1000)}:F>` }).setColor(0x5865f2);
    await i.reply({ embeds: [emb], ephemeral: true });
  }),
  mk('avatar', 'Show a user’s avatar.', 'administrator', b => b.addUserOption(o => o.setName('user').setDescription('User').setRequired(true)), async (i) => {
    const u = i.options.getUser('user', true); const emb = new EmbedBuilder().setTitle(`${u.tag}’s avatar`).setImage(u.displayAvatarURL({ size: 512 })).setColor(0x5865f2);
    await i.reply({ embeds: [emb], ephemeral: true });
  }),
  mk('botinfo', 'Show information about this bot.', 'administrator', b => b, async (i) => {
    const c = i.client;
    // Populate the guild cache so server/member counts are real, not just
    // whatever happened to be cached at startup.
    try { await c.guilds.fetch(); } catch { /* keep cached guilds on failure */ }
    const guilds = [...c.guilds.cache.values()];
    const totalMembers = guilds.reduce((n, g) => n + (g.memberCount ?? 0), 0);
    const uptimeMs = c.uptime ?? 0;
    const uptimeDays = Math.floor(uptimeMs / 86400000);
    const uptimeHours = Math.floor((uptimeMs % 86400000) / 3600000);
    const uptimeMinutes = Math.floor((uptimeMs % 3600000) / 60000);
    const uptimeSeconds = Math.floor((uptimeMs % 60000) / 1000);
    const uptime = uptimeDays > 0 ? `${uptimeDays}d ${uptimeHours}h ${uptimeMinutes}m` : uptimeHours > 0 ? `${uptimeHours}h ${uptimeMinutes}m ${uptimeSeconds}s` : `${uptimeMinutes}m ${uptimeSeconds}s`;
    const emb = new EmbedBuilder()
      .setTitle(c.user?.tag ?? 'Bot info')
      .setThumbnail(c.user?.displayAvatarURL({ size: 256 }) ?? null)
      .addFields(
        { name: 'Servers', value: String(guilds.length), inline: true },
        { name: 'Total members', value: String(totalMembers), inline: true },
        { name: 'Uptime', value: uptime, inline: true },
        { name: 'Bot ID', value: c.user?.id ?? '?', inline: true },
        { name: 'discord.js', value: `v${discordJsVersion}`, inline: true },
      )
      .setColor(0x5865f2);
    const buttons: ButtonBuilder[] = [];
    const supportUrl = process.env.SUPPORT_SERVER_URL?.trim();
    if (supportUrl) buttons.push(new ButtonBuilder().setLabel('Join Main Server').setStyle(ButtonStyle.Link).setURL(supportUrl));
    const clientId = c.user?.id;
    if (clientId) buttons.push(new ButtonBuilder().setLabel('Invite Bot').setStyle(ButtonStyle.Link).setURL(`https://discord.com/oauth2/authorize?client_id=${clientId}&scope=bot%20applications.commands&permissions=1099511627775`));
    const components = buttons.length ? [new ActionRowBuilder<ButtonBuilder>().addComponents(buttons)] : [];
    await i.reply({ embeds: [emb], components, ephemeral: true });
  }),
  mk('ping', 'Check the bot’s latency.', 'administrator', b => b, async (i) => {
    await i.reply({ content: `Pong! WebSocket heartbeat: ${i.client.ws.ping}ms.`, ephemeral: true });
  }),
];
