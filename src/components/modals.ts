import type { ModalSubmitInteraction } from 'discord.js';
import { getEmbedSession, getComponentsSession } from './sessions';
import { audit } from '../database/repositories';
export async function handleModal(i: ModalSubmitInteraction): Promise<void> {
  const [ns, arg] = i.customId.split(':');
  if (ns === 'embed') {
    const s = getEmbedSession(i.guildId!, i.user.id);
    if (arg === 'modal-basic') {
      const title = i.fields.getTextInputValue('title'); const desc = i.fields.getTextInputValue('description');
      const color = i.fields.getTextInputValue('color');
      if (title !== undefined) s.embed.title = title; if (desc !== undefined) s.embed.description = desc;
      if (color) { const hex = color.replace('#', ''); if (/^[0-9a-fA-F]{6}$/.test(hex)) s.embed.color = parseInt(hex, 16); else { await i.reply({ content: 'Invalid hex color — use e.g. #5865F2.', ephemeral: true }); return; } }
      await i.reply({ content: 'Embed updated. Use Preview to check it.', ephemeral: true }); return;
    }
    if (arg === 'modal-color') {
      const color = i.fields.getTextInputValue('color'); const hex = color.replace('#', '');
      if (!/^[0-9a-fA-F]{6}$/.test(hex)) { await i.reply({ content: 'Invalid hex color — use e.g. #5865F2.', ephemeral: true }); return; }
      s.embed.color = parseInt(hex, 16); await i.reply({ content: 'Color updated.', ephemeral: true }); return;
    }
    if (arg === 'modal-field') {
      const fields = (s.embed.fields as { name: string; value: string; inline?: boolean }[]) || [];
      if (fields.length >= 25) { await i.reply({ content: 'Embeds support at most 25 fields.', ephemeral: true }); return; }
      fields.push({ name: i.fields.getTextInputValue('name'), value: i.fields.getTextInputValue('value'), inline: false });
      s.embed.fields = fields; await i.reply({ content: 'Field added.', ephemeral: true }); return;
    }
  }
  if (ns === 'comp' && arg === 'modal-text') {
    const s = getComponentsSession(i.guildId!, i.user.id);
    s.blocks.push({ type: 'text', text: i.fields.getTextInputValue('text') });
    await i.reply({ content: 'Text block added to the draft.', ephemeral: true }); return;
  }
  await i.reply({ content: 'Unknown modal.', ephemeral: true });
}
