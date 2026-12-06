import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder, MessageFlags, ContainerBuilder, TextDisplayBuilder, type ButtonInteraction, type GuildMember, PermissionFlagsBits } from 'discord.js';
import { takePending, cancelPending } from '../utils/confirm';
import { hasAccess, canModerate, botCanModerate, getAccessLevel } from '../services/permission-service';
import { UNAUTHORIZED_MESSAGE } from '../core/config';
import { recordCase, notifyTarget } from '../services/moderation-service';
import { getCasesForUser, clearWarnings, audit, removeCase } from '../database/repositories';
import { getDb } from '../database/connection';
import { decryptSecret } from '../utils/crypto';
import { logError, userErrorMessage } from '../utils/errors';
import { auditEmbed, logToChannel } from '../services/audit-service';
import { getEmbedSession, getComponentsSession } from './sessions';
import { buildEmbedFromSession } from '../commands/embed';
import { sendDm } from '../services/notification-service';
import { formatDuration } from '../utils/duration';

async function requireStaff(i: ButtonInteraction, level: 'moderator' | 'administrator' | 'server_owner' | 'bot_owner'): Promise<boolean> {
  if (!i.guild || !i.member) return false;
  if (!hasAccess(i.member as GuildMember, level)) { await i.reply({ content: UNAUTHORIZED_MESSAGE, ephemeral: true }); return false; }
  return true;
}

export async function handleButton(i: ButtonInteraction): Promise<void> {
  const [ns, arg] = i.customId.split(':');
  try {
    if (ns === 'confirm' || ns === 'cancel') {
      if (!i.guild) { await i.reply({ content: 'This must be used in a server.', ephemeral: true }); return; }
      if (ns === 'cancel') { const ok = cancelPending(arg); await i.update({ content: ok ? 'Cancelled. No action was taken.' : 'That confirmation already expired or was used.', components: [] }); return; }
      const pending = takePending(arg);
      if (!pending) { await i.reply({ content: 'That confirmation expired or was already used.', ephemeral: true }); return; }
      if (pending.actorId !== i.user.id) { await i.reply({ content: 'Only the staff member who started this action can confirm it.', ephemeral: true }); return; }
      if (!await requireStaff(i, 'moderator')) return;
      await executePending(i, pending);
      return;
    }
    if (ns === 'embed') { await handleEmbedButton(i, arg); return; }
    if (ns === 'comp') { await handleComponentsButton(i, arg); return; }
    await i.reply({ content: 'Unknown button.', ephemeral: true });
  } catch (e) { logError('button:' + i.customId, e); if (!i.replied && !i.deferred) await i.reply({ content: userErrorMessage(e), ephemeral: true }).catch(() => undefined); }
}

async function executePending(i: ButtonInteraction, p: import('../core/types').PendingAction): Promise<void> {
  const guild = i.guild!; const actor = i.member as GuildMember;
  const target = p.targetId ? await guild.members.fetch(p.targetId).catch(() => null) : null;
  const label = `${actor.user.tag}`;
  const finish = async (text: string) => { if (i.replied || i.deferred) await i.followUp({ content: text, ephemeral: true }).catch(() => undefined); else await i.update({ content: text, components: [] }).catch(() => undefined); };
  // Revalidate hierarchy at confirm time
  if (target && ['ban', 'kick', 'warn', 'timeout'].includes(p.kind)) {
    const c = canModerate(actor, target); if (!c.ok) { await finish(c.reason!); return; }
    const b = botCanModerate(guild.members.me!, target); if (!b.ok) { await finish(b.reason!); return; }
  }
  try {
    switch (p.kind) {
      case 'ban': {
        const { caseId } = await recordCase({ guildId: guild.id, targetId: target!.id, moderatorId: actor.id, action: 'BAN', reason: p.reason!, dmStatus: 'not_attempted' });
        const dm = await notifyTarget(target!, 'Ban', p.reason!, label, null, caseId);
        getDb().prepare(`UPDATE cases SET dm_status=? WHERE case_id=?`).run(dm, caseId);
        await target!.ban({ reason: `${p.reason!} (Case ${caseId})`, deleteMessageSeconds: p.deleteMessageSeconds ?? 0 });
        audit(guild.id, actor.id, 'BAN', 'success', { targetId: target!.id, caseId, detail: `dm=${dm}` });
        await logToChannel(i.client, guild.id, auditEmbed('Ban', [{ name: 'Target', value: `<@${target!.id}>` }, { name: 'Moderator', value: `<@${actor.id}>` }, { name: 'Case', value: caseId }, { name: 'DM', value: dm }]));
        await finish(`Banned <@${target!.id}>. Case \`${caseId}\`. DM: ${dm}.`); return;
      }
      case 'kick': {
        const { caseId } = await recordCase({ guildId: guild.id, targetId: target!.id, moderatorId: actor.id, action: 'KICK', reason: p.reason!, dmStatus: 'not_attempted' });
        const dm = await notifyTarget(target!, 'Kick', p.reason!, label, null, caseId);
        getDb().prepare(`UPDATE cases SET dm_status=? WHERE case_id=?`).run(dm, caseId);
        await target!.kick(`${p.reason!} (Case ${caseId})`);
        audit(guild.id, actor.id, 'KICK', 'success', { targetId: target!.id, caseId, detail: `dm=${dm}` });
        await finish(`Kicked <@${target!.id}>. Case \`${caseId}\`. DM: ${dm}.`); return;
      }
      case 'warn': {
        const { caseId } = await recordCase({ guildId: guild.id, targetId: target!.id, moderatorId: actor.id, action: 'WARN', reason: p.reason!, dmStatus: 'not_attempted' });
        const dm = await notifyTarget(target!, 'Warning', p.reason!, label, null, caseId);
        getDb().prepare(`UPDATE cases SET dm_status=? WHERE case_id=?`).run(dm, caseId);
        audit(guild.id, actor.id, 'WARN', 'success', { targetId: target!.id, caseId, detail: `dm=${dm}` });
        await finish(`Warned <@${target!.id}>. Case \`${caseId}\`. DM: ${dm}.`); return;
      }
      case 'timeout': {
        const { caseId } = await recordCase({ guildId: guild.id, targetId: target!.id, moderatorId: actor.id, action: 'TIMEOUT', reason: p.reason!, durationSeconds: p.durationSeconds, dmStatus: 'not_attempted' });
        const dm = await notifyTarget(target!, 'Timeout', p.reason!, label, p.durationSeconds ?? null, caseId);
        getDb().prepare(`UPDATE cases SET dm_status=? WHERE case_id=?`).run(dm, caseId);
        await target!.timeout(p.durationSeconds! * 1000, `${p.reason!} (Case ${caseId})`);
        audit(guild.id, actor.id, 'TIMEOUT', 'success', { targetId: target!.id, caseId, detail: `dm=${dm} duration=${p.durationSeconds}s` });
        await finish(`Timed out <@${target!.id}> for ${formatDuration(p.durationSeconds!)}. Case \`${caseId}\`. DM: ${dm}.`); return;
      }
      case 'warnings-clear': {
        const n = clearWarnings(guild.id, p.targetId!, actor.id, p.reason!);
        audit(guild.id, actor.id, 'WARNINGS_CLEAR', 'success', { targetId: p.targetId, detail: `cleared=${n} reason=${p.reason}` });
        await finish(`Cleared ${n} warning(s) for <@${p.targetId}>. An audit record was preserved.`); return;
      }
      case 'purge': {
        const ch = await guild.channels.fetch(p.channelId!).catch(() => null) as import('discord.js').TextChannel | null;
        if (!ch || !('bulkDelete' in ch)) { await finish('Channel not found.'); return; }
        const deleted = await ch.bulkDelete(p.amount!, true);
        audit(guild.id, actor.id, 'PURGE', 'success', { detail: `channel=${ch.id} deleted=${deleted.size}` });
        await finish(`Deleted ${deleted.size} message(s) in <#${ch.id}>.`); return;
      }
      case 'webhook-delete': {
        const row = getDb().prepare(`SELECT * FROM webhook_records WHERE webhook_id=?`).get(p.webhookId!) as { name: string } | undefined;
        try { const wh = await i.client.fetchWebhook(p.webhookId!); await wh.delete('Deleted via bot'); } catch { /* already gone */ }
        getDb().prepare(`DELETE FROM webhook_records WHERE webhook_id=?`).run(p.webhookId!);
        audit(guild.id, actor.id, 'WEBHOOK_DELETE', 'success', { detail: `webhook=${p.webhookId}` });
        await finish(`Webhook **${row?.name ?? p.webhookId}** deleted.`); return;
      }
      case 'dm-send': {
        const user = await i.client.users.fetch(p.targetId!);
        const status = await sendDm(user, p.dmText!);
        getDb().prepare(`INSERT INTO dm_cooldowns (guild_id,moderator_id,last_sent) VALUES (?,?,?) ON CONFLICT(guild_id,moderator_id) DO UPDATE SET last_sent=excluded.last_sent`).run(guild.id, actor.id, Date.now());
        audit(guild.id, actor.id, 'DM_SEND', status === 'sent' ? 'success' : 'failed', { targetId: p.targetId, detail: `delivery=${status}` });
        await finish(status === 'sent' ? `DM sent to <@${p.targetId}>.` : `Could not deliver the DM to <@${p.targetId}> (${status} — they may have DMs disabled).`); return;
      }
      case 'honeypot-punishment': {
        const { upsertHoneypotConfig, getHoneypotConfig } = await import('../services/honeypot-service');
        const cfg = getHoneypotConfig(guild.id, p.channelId!);
        if (cfg) { upsertHoneypotConfig({ ...cfg, punishment: (p.reason as 'TIMEOUT' | 'KICK' | 'BAN') }); audit(guild.id, actor.id, 'HONEYPOT_CONFIGURE', 'success', { detail: `channel=${p.channelId} punishment=${p.reason}` }); }
        await finish(`Honey Pot punishment for <#${p.channelId}> set to **${p.reason}**.`); return;
      }
      default: await finish('Unknown pending action.'); return;
    }
  } catch (e) { logError('executePending:' + p.kind, e); await finish(userErrorMessage(e)); }
}

async function handleEmbedButton(i: ButtonInteraction, arg: string): Promise<void> {
  if (!await requireStaff(i, 'administrator')) return;
  const s = getEmbedSession(i.guildId!, i.user.id);
  if (arg === 'edit-basic') {
    // Discord rejects a modal text input with an empty prefilled value:
    // never call setValue('') — only prefill when there is a value.
    const titleInput = new TextInputBuilder().setCustomId('title').setLabel('Title').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(256);
    if (s.embed.title) titleInput.setValue(String(s.embed.title));
    const descInput = new TextInputBuilder().setCustomId('description').setLabel('Description').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(4096);
    if (s.embed.description) descInput.setValue(String(s.embed.description));
    const colorValue = typeof s.embed.color === 'number' ? `#${s.embed.color.toString(16).padStart(6, '0')}` : '';
    const colorInput = new TextInputBuilder().setCustomId('color').setLabel('Color (hex, e.g. #5865F2)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(7);
    if (colorValue) colorInput.setValue(colorValue);
    const modal = new ModalBuilder().setCustomId('embed:modal-basic').setTitle('Edit embed');
    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(titleInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(descInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(colorInput),
    );
    await i.showModal(modal); return;
  }
  if (arg === 'edit-color' || arg === 'add-field') {
    const modal = new ModalBuilder().setCustomId(arg === 'add-field' ? 'embed:modal-field' : 'embed:modal-color').setTitle(arg === 'add-field' ? 'Add field' : 'Edit color');
    if (arg === 'add-field') {
      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId('name').setLabel('Field name').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(256)),
        new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId('value').setLabel('Field value').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1024)),
      );
    } else {
      modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId('color').setLabel('Color (hex, e.g. #5865F2)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(7)));
    }
    await i.showModal(modal); return;
  }
  if (arg === 'preview') { await i.reply({ embeds: [buildEmbedFromSession(s)], ephemeral: true }); return; }
  if (arg === 'send') {
    // Send to the channel the session was created in (the interaction channel), or ask via /embed send.
    const ch = i.channel; if (!ch || !('send' in ch)) { await i.reply({ content: 'Use /embed send with a channel to send this draft.', ephemeral: true }); return; }
    const msg = await (ch as import('discord.js').TextChannel).send({ embeds: [buildEmbedFromSession(s)] });
    audit(i.guildId, i.user.id, 'EMBED_SEND', 'success', { detail: `channel=${ch.id} message=${msg.id}` });
    await i.reply({ content: `Embed sent (message ${msg.id}).`, ephemeral: true }); return;
  }
}

async function handleComponentsButton(i: ButtonInteraction, arg: string): Promise<void> {
  if (!await requireStaff(i, 'administrator')) return;
  const s = getComponentsSession(i.guildId!, i.user.id);
  if (arg === 'add-text') {
    const modal = new ModalBuilder().setCustomId('comp:modal-text').setTitle('Add text display');
    modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId('text').setLabel('Text').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(4000)));
    await i.showModal(modal); return;
  }
  if (arg === 'add-separator') { s.blocks.push({ type: 'separator' }); await i.reply({ content: 'Separator added to the draft.', ephemeral: true }); return; }
  if (arg === 'preview') {
    const container = new ContainerBuilder();
    for (const b of s.blocks) if (b.type === 'text') container.addTextDisplayComponents(new TextDisplayBuilder().setContent(b.text || ''));
    await i.reply({ components: [container], flags: MessageFlags.IsComponentsV2, ephemeral: true }); return;
  }
  if (arg === 'send') {
    const ch = i.channel; if (!ch || !('send' in ch)) { await i.reply({ content: 'Use /components send with a channel.', ephemeral: true }); return; }
    const container = new ContainerBuilder();
    for (const b of s.blocks) if (b.type === 'text') container.addTextDisplayComponents(new TextDisplayBuilder().setContent(b.text || ''));
    const msg = await (ch as import('discord.js').TextChannel).send({ components: [container], flags: MessageFlags.IsComponentsV2 });
    audit(i.guildId, i.user.id, 'COMPONENTS_SEND', 'success', { detail: `channel=${ch.id} message=${msg.id}` });
    await i.reply({ content: `Components V2 message sent (message ${msg.id}).`, ephemeral: true }); return;
  }
}
export { getAccessLevel, PermissionFlagsBits, EmbedBuilder };
