import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import type { BotCommand } from '../core/types';
import { getDb } from '../database/connection';
import { encryptSecret } from '../utils/crypto';
import { audit } from '../database/repositories';
import { askConfirmation } from '../utils/confirm';
// Webhook tokens are NEVER logged or displayed. Only the webhook ID and name are shown.
// The token is stored AES-256-GCM encrypted (see utils/crypto.ts).
const webhook: BotCommand = {
  requiredAccess: 'administrator',
  data: new SlashCommandBuilder().setName('webhook').setDescription('Manage webhooks created by this bot.')
    .addSubcommand(s => s.setName('create').setDescription('Create a webhook.').addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)).addStringOption(o => o.setName('name').setDescription('Webhook name').setRequired(true).setMaxLength(80)))
    .addSubcommand(s => s.setName('edit').setDescription('Edit a managed webhook.').addStringOption(o => o.setName('webhook_id').setDescription('Webhook ID').setRequired(true)).addStringOption(o => o.setName('name').setDescription('New name').setRequired(true).setMaxLength(80)).addStringOption(o => o.setName('avatar').setDescription('Avatar image URL')))
    .addSubcommand(s => s.setName('delete').setDescription('Delete a managed webhook.').addStringOption(o => o.setName('webhook_id').setDescription('Webhook ID').setRequired(true)))
    .addSubcommand(s => s.setName('send').setDescription('Send a message through a managed webhook.').addStringOption(o => o.setName('webhook_id').setDescription('Webhook ID').setRequired(true)).addStringOption(o => o.setName('content').setDescription('Message content').setRequired(true).setMaxLength(2000)))
    .addSubcommand(s => s.setName('list').setDescription('List webhooks managed by this bot.').addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true))),
  execute: async (i) => {
    const sub = i.options.getSubcommand(); const db = getDb();
    if (sub === 'create') {
      const ch = i.options.getChannel('channel', true); const name = i.options.getString('name', true);
      if (!('createWebhook' in ch)) { await i.reply({ content: 'Webhooks cannot be created in that channel type.', ephemeral: true }); return; }
      try {
        const wh = await (ch as import('discord.js').TextChannel).createWebhook({ name, reason: `Created by ${i.user.tag}` });
        if (!wh.token) { await i.reply({ content: 'Discord did not return a webhook token; the webhook was not stored.', ephemeral: true }); return; }
        db.prepare(`INSERT INTO webhook_records (webhook_id,guild_id,channel_id,name,encrypted_token,created_by,created_at) VALUES (?,?,?,?,?,?,?)`).run(wh.id, i.guildId, ch.id, name, encryptSecret(wh.token), i.user.id, Date.now());
        audit(i.guildId, i.user.id, 'WEBHOOK_CREATE', 'success', { detail: `webhook=${wh.id} channel=${ch.id}` });
        await i.reply({ content: `Webhook **${name}** created in <#${ch.id}> (ID: \`${wh.id}\`). The token is stored encrypted and is never shown.`, ephemeral: true });
      } catch { await i.reply({ content: 'Could not create a webhook. I need Manage Webhooks permission in that channel.', ephemeral: true }); }
      return;
    }
    if (sub === 'list') {
      const ch = i.options.getChannel('channel', true);
      const rows = db.prepare(`SELECT webhook_id,name FROM webhook_records WHERE guild_id=? AND channel_id=?`).all(i.guildId, ch.id) as { webhook_id: string; name: string }[];
      await i.reply({ content: rows.length ? 'Webhooks managed by this bot:\n' + rows.map(r => `• **${r.name}** — \`${r.webhook_id}\``).join('\n') : 'No webhooks managed by this bot in that channel.', ephemeral: true }); return;
    }
    const webhookId = i.options.getString('webhook_id', true);
    const row = db.prepare(`SELECT * FROM webhook_records WHERE webhook_id=? AND guild_id=?`).get(webhookId, i.guildId) as { webhook_id: string; channel_id: string; name: string } | undefined;
    if (!row) { await i.reply({ content: 'That webhook is not managed by this bot, or it does not exist in this server. I will not manage webhooks I did not create.', ephemeral: true }); return; }
    if (sub === 'delete') { await askConfirmation(i, `Delete webhook **${row.name}** (\`${webhookId}\`)?`, { kind: 'webhook-delete', guildId: i.guildId!, actorId: i.user.id, webhookId }); return; }
    if (sub === 'edit') {
      const name = i.options.getString('name', true); const avatar = i.options.getString('avatar');
      try {
        const wh = await i.client.fetchWebhook(webhookId);
        await wh.edit({ name, ...(avatar ? { avatar } : {}) });
        db.prepare(`UPDATE webhook_records SET name=? WHERE webhook_id=?`).run(name, webhookId);
        audit(i.guildId, i.user.id, 'WEBHOOK_EDIT', 'success', { detail: `webhook=${webhookId}` });
        await i.reply({ content: `Webhook renamed to **${name}**.`, ephemeral: true });
      } catch { await i.reply({ content: 'Could not edit that webhook. It may have been deleted in Discord.', ephemeral: true }); }
      return;
    }
    if (sub === 'send') {
      const content = i.options.getString('content', true);
      try {
        const wh = await i.client.fetchWebhook(webhookId);
        await wh.send({ content });
        audit(i.guildId, i.user.id, 'WEBHOOK_SEND', 'success', { detail: `webhook=${webhookId}` });
        await i.reply({ content: 'Message sent through the webhook.', ephemeral: true });
      } catch { await i.reply({ content: 'Could not send through that webhook.', ephemeral: true }); }
      return;
    }
  },
};
export const webhookCommands: BotCommand[] = [webhook];
