import type { ModalSubmitInteraction } from 'discord.js';
import { getEmbedSession, getComponentsSession } from './sessions';
import { buildEmbedFromSession } from '../commands/embed';
import { audit } from '../database/repositories';

// getTextInputValue throws if the field is not in this modal, so read
// optional fields defensively: a missing field means "no change", not an error.
function getField(i: ModalSubmitInteraction, id: string): string | undefined {
  try { return i.fields.getTextInputValue(id); } catch { return undefined; }
}

export async function handleModal(i: ModalSubmitInteraction): Promise<void> {
  const [ns, arg] = i.customId.split(':');
  if (ns === 'embed') {
    const s = getEmbedSession(i.guildId!, i.user.id);
    if (arg === 'modal-basic') {
      const title = getField(i, 'title'); const desc = getField(i, 'description');
      // The /embed edit modal has no color field — only read it when present.
      const color = getField(i, 'color');
      if (title !== undefined) s.embed.title = title; if (desc !== undefined) s.embed.description = desc;
      if (color) { const hex = color.replace('#', ''); if (/^[0-9a-fA-F]{6}$/.test(hex)) s.embed.color = parseInt(hex, 16); else { await i.reply({ content: 'Invalid hex color — use e.g. #5865F2.', ephemeral: true }); return; } }
      // If this session is editing a sent message, apply the edit to that
      // message now instead of only updating the draft.
      if (s.messageId && s.channelId) {
        try {
          const ch = await i.client.channels.fetch(s.channelId).catch(() => null) as import('discord.js').TextChannel | null;
          const msg = ch ? await ch.messages.fetch(s.messageId).catch(() => null) : null;
          if (!msg || !msg.editable) {
            await i.reply({ content: 'Embed draft updated, but the original message could not be edited (it may have been deleted, or the bot can no longer edit it). Use /embed send to send it as a new message.', ephemeral: true });
            return;
          }
          await msg.edit({ embeds: [buildEmbedFromSession(s)] });
          audit(i.guildId, i.user.id, 'EMBED_EDIT', 'success', { detail: `channel=${s.channelId} message=${s.messageId}` });
          await i.reply({ content: `Embed updated and message ${s.messageId} edited.`, ephemeral: true });
          return;
        } catch (e) {
          await i.reply({ content: 'Embed draft updated, but editing the original message failed. Use /embed send to send it as a new message.', ephemeral: true });
          return;
        }
      }
      await i.reply({ content: 'Embed updated. Use Preview to check it.', ephemeral: true }); return;
    }
    if (arg === 'modal-color') {
      const color = getField(i, 'color');
      if (!color) { await i.reply({ content: 'No color was entered.', ephemeral: true }); return; }
      const hex = color.replace('#', '');
      if (!/^[0-9a-fA-F]{6}$/.test(hex)) { await i.reply({ content: 'Invalid hex color — use e.g. #5865F2.', ephemeral: true }); return; }
      s.embed.color = parseInt(hex, 16); await i.reply({ content: 'Color updated.', ephemeral: true }); return;
    }
    if (arg === 'modal-field') {
      const name = getField(i, 'name'); const value = getField(i, 'value');
      if (!name || !value) { await i.reply({ content: 'Field name and value are required.', ephemeral: true }); return; }
      const fields = (s.embed.fields as { name: string; value: string; inline?: boolean }[]) || [];
      if (fields.length >= 25) { await i.reply({ content: 'Embeds support at most 25 fields.', ephemeral: true }); return; }
      fields.push({ name, value, inline: false });
      s.embed.fields = fields; await i.reply({ content: 'Field added.', ephemeral: true }); return;
    }
  }
  if (ns === 'comp' && arg === 'modal-text') {
    const s = getComponentsSession(i.guildId!, i.user.id);
    const text = getField(i, 'text');
    if (!text) { await i.reply({ content: 'Text is required.', ephemeral: true }); return; }
    s.blocks.push({ type: 'text', text });
    await i.reply({ content: 'Text block added to the draft.', ephemeral: true }); return;
  }
  await i.reply({ content: 'Unknown modal.', ephemeral: true });
}
