import { type Client, type Message, PermissionFlagsBits } from 'discord.js';
import { getHoneypotConfig, incrementCount, alreadyProcessed, markProcessed, parseJsonList } from '../services/honeypot-service';
import { recordCase, notifyTarget } from '../services/moderation-service';
import { audit } from '../database/repositories';
import { auditEmbed, logToChannel } from '../services/audit-service';
import { logError } from '../utils/errors';
import { formatDuration } from '../utils/duration';
export function registerMessageCreate(client: Client): void {
  client.on('messageCreate', async (msg: Message) => {
    try {
      if (!msg.guild || msg.author.bot || msg.webhookId) return; // ignore bots and webhooks
      if (msg.guild.ownerId === msg.author.id) return; // never punish Server Owner
      const cfg = getHoneypotConfig(msg.guild.id, msg.channel.id);
      if (!cfg || !cfg.enabled) return;
      if (alreadyProcessed(msg.id)) return; // duplicate prevention (unique message_id)
      const member = await msg.guild.members.fetch(msg.author.id).catch(() => null);
      if (!member) return;
      const exemptRoles = parseJsonList(cfg.exempt_roles); const exemptUsers = parseJsonList(cfg.exempt_users);
      if (exemptUsers.includes(msg.author.id)) return;
      if (member.roles.cache.some(r => exemptRoles.includes(r.id))) return;
      const count = incrementCount(msg.guild.id, msg.channel.id, msg.author.id, cfg.reset_seconds);
      const threshold = cfg.threshold;
      let actionTaken = 'logged';
      if (cfg.dry_run) {
        actionTaken = 'dry-run (no punishment)';
      } else if (cfg.warn_first && count < threshold) {
        // First violations (below threshold) are a warning only, per default safe behavior.
        const { caseId } = await recordCase({ guildId: msg.guild.id, targetId: msg.author.id, moderatorId: client.user!.id, action: 'WARN', reason: cfg.custom_reason, dmStatus: 'not_attempted' });
        const dm = cfg.dm_notify ? await notifyTarget(member, 'Warning (Honey Pot)', cfg.custom_reason, 'Honey Pot (automated)', null, caseId) : 'not_attempted';
        actionTaken = `warned (case ${caseId}, dm=${dm})`;
      } else if (count >= threshold) {
        const bot = msg.guild.members.me!;
        const canTimeout = cfg.punishment === 'TIMEOUT' && bot.permissions.has(PermissionFlagsBits.ModerateMembers);
        const canKick = cfg.punishment === 'KICK' && bot.permissions.has(PermissionFlagsBits.KickMembers);
        const canBan = cfg.punishment === 'BAN' && bot.permissions.has(PermissionFlagsBits.BanMembers);
        const hierarchyOk = bot.roles.highest.comparePositionTo(member.roles.highest) > 0;
        if (!hierarchyOk || !(canTimeout || canKick || canBan)) {
          actionTaken = `failed: missing permission or role hierarchy (punishment=${cfg.punishment})`;
        } else {
          const { caseId } = await recordCase({ guildId: msg.guild.id, targetId: msg.author.id, moderatorId: client.user!.id, action: `HONEYPOT_${cfg.punishment}`, reason: cfg.custom_reason, durationSeconds: cfg.punishment === 'TIMEOUT' ? cfg.timeout_seconds : null, dmStatus: 'not_attempted' });
          const dm = cfg.dm_notify ? await notifyTarget(member, `Honey Pot ${cfg.punishment}`, cfg.custom_reason, 'Honey Pot (automated)', cfg.punishment === 'TIMEOUT' ? cfg.timeout_seconds : null, caseId) : 'not_attempted';
          if (cfg.punishment === 'TIMEOUT') await member.timeout(cfg.timeout_seconds * 1000, `${cfg.custom_reason} (Case ${caseId})`);
          else if (cfg.punishment === 'KICK') await member.kick(`${cfg.custom_reason} (Case ${caseId})`);
          else await member.ban({ reason: `${cfg.custom_reason} (Case ${caseId})` });
          actionTaken = `${cfg.punishment.toLowerCase()} (case ${caseId}, dm=${dm})`;
          // Escalation: if enabled and threshold reached again, the next cycle repeats;
          // explicit escalation policy is recorded in config and audit, not silently upgraded.
        }
      }
      markProcessed(msg.id, msg.guild.id, msg.channel.id, msg.author.id, actionTaken);
      audit(msg.guild.id, client.user!.id, 'HONEYPOT_TRIGGER', 'success', { targetId: msg.author.id, detail: `channel=${msg.channel.id} count=${count}/${threshold} action=${actionTaken}` });
      await logToChannel(client, msg.guild.id, auditEmbed('Honey Pot trigger', [
        { name: 'User', value: `<@${msg.author.id}>` }, { name: 'Channel', value: `<#${msg.channel.id}>` },
        { name: 'Count', value: `${count}/${threshold}` }, { name: 'Action', value: actionTaken },
      ]));
    } catch (e) { logError('honeypot messageCreate', e); }
  });
}
