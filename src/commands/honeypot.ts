import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../core/types';
import { getDb } from '../database/connection';
import { getHoneypotConfig, listHoneypotConfigs, upsertHoneypotConfig, getCount, resetCount, parseJsonList, type HoneypotConfig } from '../services/honeypot-service';
import { audit } from '../database/repositories';
import { askConfirmation } from '../utils/confirm';
import { parseDuration, formatDuration } from '../utils/duration';
function defaultConfig(guildId: string, channelId: string): HoneypotConfig {
  return { guild_id: guildId, channel_id: channelId, enabled: 1, punishment: 'TIMEOUT', timeout_seconds: 600, threshold: 3, escalation: 'none', reset_seconds: 86400, custom_reason: 'Honey Pot violation', warn_first: 1, dm_notify: 1, dry_run: 0, exempt_roles: '[]', exempt_users: '[]' };
}
const honeypot: BotCommand = {
  requiredAccess: 'administrator',
  data: new SlashCommandBuilder().setName('honeypot').setDescription('Honey Pot protection configuration.')
    .addSubcommand(s => s.setName('setup').setDescription('Monitor a channel as a Honey Pot.').addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)))
    .addSubcommand(s => s.setName('remove').setDescription('Stop monitoring a channel.').addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('List monitored Honey Pot channels.'))
    .addSubcommand(s => s.setName('status').setDescription('Show Honey Pot status.'))
    .addSubcommand(s => s.setName('configure').setDescription('Change a Honey Pot setting.').addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)).addStringOption(o => o.setName('setting').setDescription('Setting').setRequired(true).addChoices(
      { name: 'enabled', value: 'enabled' }, { name: 'punishment', value: 'punishment' }, { name: 'timeout_duration', value: 'timeout_duration' },
      { name: 'threshold', value: 'threshold' }, { name: 'escalation', value: 'escalation' }, { name: 'reset_period', value: 'reset_period' },
      { name: 'custom_reason', value: 'custom_reason' }, { name: 'warn_first', value: 'warn_first' }, { name: 'dm_notify', value: 'dm_notify' },
      { name: 'dry_run', value: 'dry_run' }, { name: 'exempt_role_add', value: 'exempt_role_add' }, { name: 'exempt_user_add', value: 'exempt_user_add' }))
      .addStringOption(o => o.setName('value').setDescription('New value').setRequired(true)))
    .addSubcommand(s => s.setName('count').setDescription('Show a user’s violation count.').addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
    .addSubcommand(s => s.setName('reset').setDescription('Reset a user’s violation count.').addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
    .addSubcommand(s => s.setName('dryrun').setDescription('Show what would happen for a message in a channel (no punishment).').addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true))),
  execute: async (i) => {
    const sub = i.options.getSubcommand();
    if (sub === 'setup') {
      const ch = i.options.getChannel('channel', true); const cfg = defaultConfig(i.guildId!, ch.id);
      upsertHoneypotConfig(cfg); audit(i.guildId, i.user.id, 'HONEYPOT_SETUP', 'success', { detail: `channel=${ch.id}` });
      // Post a public setup embed in the selected channel so members see
      // this channel is monitored. A send failure must not undo the setup.
      let embedMessageId: string | null = null;
      try {
        const textChannel = await i.guild!.channels.fetch(ch.id).catch(() => null);
        if (!textChannel || !('send' in textChannel)) throw new Error('Channel is not a text channel the bot can send to.');
        const embed = new EmbedBuilder()
          .setTitle('Honey Pot Active')
          .setDescription('This channel is monitored. Any message here from a non-exempt member counts as a Honey Pot violation and may trigger moderation action. Do not post here unless you are supposed to.')
          .setColor(0xED4245)
          .addFields(
            { name: 'Status', value: cfg.enabled ? 'Enabled' : 'Disabled', inline: true },
            { name: 'Punishment', value: cfg.punishment, inline: true },
            { name: 'Timeout', value: formatDuration(cfg.timeout_seconds), inline: true },
            { name: 'Threshold', value: `${cfg.threshold} violation${cfg.threshold === 1 ? '' : 's'}`, inline: true },
            { name: 'First violation', value: cfg.warn_first ? 'Warning only' : cfg.punishment, inline: true },
            { name: 'DM notification', value: cfg.dm_notify ? 'On' : 'Off', inline: true },
            { name: 'Dry-run', value: cfg.dry_run ? 'On' : 'Off', inline: true },
          )
          .setFooter({ text: `Honey Pot • Configured by ${i.user.tag}` })
          .setTimestamp(new Date());
        const msg = await (textChannel as import('discord.js').TextChannel).send({ embeds: [embed] });
        embedMessageId = msg.id;
      } catch (e) {
        console.error('Failed to send Honey Pot setup embed:', e instanceof Error ? e.message : e);
      }
      if (embedMessageId) {
        await i.reply({ content: `Honey Pot enabled for <#${ch.id}>. Setup embed posted there (message ${embedMessageId}).\nDefault: first violation is a warning, punishment TIMEOUT 10m after threshold 3, dry-run off. Use /honeypot configure to change it. Enabling KICK/BAN requires explicit confirmation via configure.`, ephemeral: true });
      } else {
        await i.reply({ content: `Honey Pot enabled for <#${ch.id}> and the setup was saved, but I could not send the setup embed to <#${ch.id}> — check that the bot has Send Messages and Embed Links permission in that channel.\nDefault: first violation is a warning, punishment TIMEOUT 10m after threshold 3, dry-run off. Use /honeypot configure to change it.`, ephemeral: true });
      }
      return;
    }
    if (sub === 'remove') { const ch = i.options.getChannel('channel', true); getDb().prepare(`DELETE FROM honeypot_config WHERE guild_id=? AND channel_id=?`).run(i.guildId, ch.id); audit(i.guildId, i.user.id, 'HONEYPOT_REMOVE', 'success', { detail: `channel=${ch.id}` }); await i.reply({ content: `Honey Pot removed for <#${ch.id}>.`, ephemeral: true }); return; }
    if (sub === 'list') { const rows = listHoneypotConfigs(i.guildId!); await i.reply({ content: rows.length ? rows.map(r => `<#${r.channel_id}> — ${r.enabled ? 'enabled' : 'disabled'} • ${r.punishment} • threshold ${r.threshold}${r.dry_run ? ' • DRY-RUN' : ''}`).join('\n') : 'No Honey Pot channels configured.', ephemeral: true }); return; }
    if (sub === 'status') { const rows = listHoneypotConfigs(i.guildId!); await i.reply({ content: rows.length ? rows.map(r => `<#${r.channel_id}>: enabled=${!!r.enabled}, punishment=${r.punishment}, timeout=${r.timeout_seconds}s, threshold=${r.threshold}, escalation=${r.escalation}, reset=${r.reset_seconds}s, warn_first=${!!r.warn_first}, dm_notify=${!!r.dm_notify}, dry_run=${!!r.dry_run}, reason="${r.custom_reason}"`).join('\n') : 'No Honey Pot channels configured.', ephemeral: true }); return; }
    if (sub === 'count') { const u = i.options.getUser('user', true); const rows = listHoneypotConfigs(i.guildId!); const total = rows.reduce((a, r) => a + getCount(i.guildId!, r.channel_id, u.id), 0); await i.reply({ content: `<@${u.id}> has ${total} Honey Pot violation(s) across configured channels (thresholds are per-channel).`, ephemeral: true }); return; }
    if (sub === 'reset') { const u = i.options.getUser('user', true); const n = resetCount(i.guildId!, u.id); audit(i.guildId, i.user.id, 'HONEYPOT_RESET', 'success', { targetId: u.id, detail: `removed=${n}` }); await i.reply({ content: `Reset Honey Pot counts for <@${u.id}> (${n} record(s) removed).`, ephemeral: true }); return; }
    if (sub === 'dryrun') { const ch = i.options.getChannel('channel', true); const cfg = getHoneypotConfig(i.guildId!, ch.id); if (!cfg) { await i.reply({ content: 'That channel is not a Honey Pot channel.', ephemeral: true }); return; } await i.reply({ content: `Dry-run for <#${ch.id}>: a non-exempt message would be counted (threshold ${cfg.threshold}), first violation ${cfg.warn_first ? 'warns only' : 'punishes'}, punishment ${cfg.punishment}${cfg.punishment === 'TIMEOUT' ? ` (${cfg.timeout_seconds}s)` : ''}, DM notify ${!!cfg.dm_notify}, dry-run currently ${!!cfg.dry_run}. No punishment is applied by this command.`, ephemeral: true }); return; }
    if (sub === 'configure') {
      const ch = i.options.getChannel('channel', true); const setting = i.options.getString('setting', true); const value = i.options.getString('value', true);
      const cfg = getHoneypotConfig(i.guildId!, ch.id) ?? defaultConfig(i.guildId!, ch.id);
      const set = (patch: Partial<HoneypotConfig>) => { upsertHoneypotConfig({ ...cfg, ...patch }); audit(i.guildId, i.user.id, 'HONEYPOT_CONFIGURE', 'success', { detail: `channel=${ch.id} ${setting}=${value}` }); };
      if (setting === 'punishment') {
        const v = value.toUpperCase(); if (!['TIMEOUT', 'KICK', 'BAN'].includes(v)) { await i.reply({ content: 'Punishment must be TIMEOUT, KICK, or BAN.', ephemeral: true }); return; }
        if (v !== 'TIMEOUT') { await askConfirmation(i, `Set Honey Pot punishment for <#${ch.id}> to **${v}**? This is an automatic ${v.toLowerCase()} on reaching the threshold.`, { kind: 'honeypot-punishment', guildId: i.guildId!, actorId: i.user.id, channelId: ch.id, reason: v }); return; }
        set({ punishment: 'TIMEOUT' }); await i.reply({ content: 'Punishment set to TIMEOUT.', ephemeral: true }); return;
      }
      if (setting === 'enabled') { const v = value.toLowerCase(); if (!['true', 'false', 'on', 'off', '1', '0'].includes(v)) { await i.reply({ content: 'Use true/false.', ephemeral: true }); return; } set({ enabled: ['true', 'on', '1'].includes(v) ? 1 : 0 }); await i.reply({ content: `Honey Pot ${['true', 'on', '1'].includes(v) ? 'enabled' : 'disabled'} for <#${ch.id}>.`, ephemeral: true }); return; }
      if (setting === 'timeout_duration') { const s = parseDuration(value); if (!s || s > 28 * 86400) { await i.reply({ content: 'Invalid timeout duration (max 28d, e.g. 10m).', ephemeral: true }); return; } set({ timeout_seconds: s }); await i.reply({ content: `Timeout duration set to ${s}s.`, ephemeral: true }); return; }
      if (setting === 'threshold') { const n = Number(value); if (!Number.isInteger(n) || n < 1 || n > 100) { await i.reply({ content: 'Threshold must be an integer 1-100.', ephemeral: true }); return; } set({ threshold: n }); await i.reply({ content: `Threshold set to ${n}.`, ephemeral: true }); return; }
      if (setting === 'escalation') { if (!['none', 'escalate'].includes(value)) { await i.reply({ content: 'Escalation must be none or escalate.', ephemeral: true }); return; } set({ escalation: value }); await i.reply({ content: `Escalation set to ${value}.`, ephemeral: true }); return; }
      if (setting === 'reset_period') { const s = parseDuration(value); if (!s) { await i.reply({ content: 'Invalid period, e.g. 24h.', ephemeral: true }); return; } set({ reset_seconds: s }); await i.reply({ content: `Count reset period set to ${s}s.`, ephemeral: true }); return; }
      if (setting === 'custom_reason') { set({ custom_reason: value.slice(0, 512) }); await i.reply({ content: 'Custom reason updated.', ephemeral: true }); return; }
      if (setting === 'warn_first' || setting === 'dm_notify' || setting === 'dry_run') { const on = ['true', 'on', '1'].includes(value.toLowerCase()); set({ [setting]: on ? 1 : 0 } as Partial<HoneypotConfig>); await i.reply({ content: `${setting} set to ${on}.`, ephemeral: true }); return; }
      if (setting === 'exempt_role_add' || setting === 'exempt_user_add') {
        const key = setting === 'exempt_role_add' ? 'exempt_roles' : 'exempt_users';
        const list = parseJsonList(cfg[key]); if (!list.includes(value)) list.push(value);
        set({ [key]: JSON.stringify(list) } as Partial<HoneypotConfig>); await i.reply({ content: `Added ${value} to ${key} for <#${ch.id}>.`, ephemeral: true }); return;
      }
    }
  },
};
export const honeypotCommands: BotCommand[] = [honeypot];
