import { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import type { BotCommand } from '../core/types';
import { getEmbedSession } from '../components/sessions';
import { validateEmbed } from '../utils/validation';
import { audit } from '../database/repositories';
function sessionRow(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId('embed:edit-basic').setLabel('Edit title / description').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('embed:edit-color').setLabel('Edit color').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('embed:add-field').setLabel('Add field').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('embed:preview').setLabel('Preview').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('embed:send').setLabel('Send').setStyle(ButtonStyle.Success),
  );
}
export function buildEmbedFromSession(s: ReturnType<typeof getEmbedSession>): EmbedBuilder {
  const e = s.embed as Record<string, unknown>;
  const b = new EmbedBuilder();
  if (e.title) b.setTitle(String(e.title)); if (e.description) b.setDescription(String(e.description));
  if (e.url) b.setURL(String(e.url)); if (e.color) b.setColor(Number(e.color));
  if (e.authorName) b.setAuthor({ name: String(e.authorName), iconURL: (e.authorIcon as string) || undefined, url: (e.authorUrl as string) || undefined });
  if (e.footerText) b.setFooter({ text: String(e.footerText), iconURL: (e.footerIcon as string) || undefined });
  if (e.thumbnail) b.setThumbnail(String(e.thumbnail)); if (e.image) b.setImage(String(e.image));
  if (e.timestamp) b.setTimestamp(new Date());
  const fields = (e.fields as { name: string; value: string; inline?: boolean }[]) || [];
  if (fields.length) b.addFields(fields);
  return b;
}
const embed: BotCommand = {
  requiredAccess: 'administrator',
  data: new SlashCommandBuilder().setName('embed').setDescription('Build and send embeds.')
    .addSubcommand(s => s.setName('create').setDescription('Start a new embed editing session.'))
    .addSubcommand(s => s.setName('edit').setDescription('Edit a sent embed message.').addStringOption(o => o.setName('message_id').setDescription('Message ID').setRequired(true)).addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)))
    .addSubcommand(s => s.setName('preview').setDescription('Preview the current embed draft.'))
    .addSubcommand(s => s.setName('send').setDescription('Send the current embed draft.').addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true))),
  execute: async (i) => {
    const sub = i.options.getSubcommand(); const s = getEmbedSession(i.guildId!, i.user.id);
    if (sub === 'create') {
      s.embed = { title: '', description: '', color: 0x5865f2, fields: [] };
      await i.reply({ content: 'Embed session started. Use the buttons below to edit, then Preview or Send.', components: [sessionRow()], ephemeral: true }); return;
    }
    if (sub === 'preview') {
      const errs = validateEmbed({ title: s.embed.title as string, description: s.embed.description as string, fields: s.embed.fields as never });
      if (errs.length) { await i.reply({ content: 'Embed validation errors:\n' + errs.join('\n'), ephemeral: true }); return; }
      await i.reply({ embeds: [buildEmbedFromSession(s)], components: [sessionRow()], ephemeral: true }); return;
    }
    if (sub === 'send') {
      const ch = i.options.getChannel('channel', true);
      if (!('send' in ch)) { await i.reply({ content: 'Cannot send to that channel type.', ephemeral: true }); return; }
      const errs = validateEmbed({ title: s.embed.title as string, description: s.embed.description as string, fields: s.embed.fields as never });
      if (errs.length) { await i.reply({ content: 'Embed validation errors:\n' + errs.join('\n'), ephemeral: true }); return; }
      const msg = await (ch as import('discord.js').TextChannel).send({ embeds: [buildEmbedFromSession(s)] });
      audit(i.guildId, i.user.id, 'EMBED_SEND', 'success', { detail: `channel=${ch.id} message=${msg.id}` });
      await i.reply({ content: `Embed sent to <#${ch.id}> (message ${msg.id}).`, ephemeral: true }); return;
    }
    if (sub === 'edit') {
      const channel = i.options.getChannel('channel', true); const messageId = i.options.getString('message_id', true);
      const msg = await (channel as import('discord.js').TextChannel).messages.fetch(messageId).catch(() => null);
      if (!msg || !msg.editable || !msg.embeds.length) { await i.reply({ content: 'That message cannot be edited by the bot, or it has no embed.', ephemeral: true }); return; }
      const e = msg.embeds[0];
      s.embed = { title: e.title ?? '', description: e.description ?? '', color: e.color ?? 0x5865f2, url: e.url ?? '', fields: e.fields.map(f => ({ name: f.name, value: f.value, inline: f.inline })) };
      s.channelId = channel.id; s.messageId = messageId;
      // Discord rejects a modal text input with an empty prefilled value:
      // never call setValue('') — only prefill when there is a value.
      const titleInput = new TextInputBuilder().setCustomId('title').setLabel('Title').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(256);
      if (s.embed.title) titleInput.setValue(String(s.embed.title));
      const descInput = new TextInputBuilder().setCustomId('description').setLabel('Description').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(4096);
      if (s.embed.description) descInput.setValue(String(s.embed.description));
      const modal = new ModalBuilder().setCustomId('embed:modal-basic').setTitle('Edit embed');
      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(titleInput),
        new ActionRowBuilder<TextInputBuilder>().addComponents(descInput),
      );
      await i.showModal(modal); return;
    }
  },
};
export const embedCommands: BotCommand[] = [embed];
export { sessionRow };
