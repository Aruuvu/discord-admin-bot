import { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, TextDisplayBuilder, MessageFlags, SeparatorBuilder, SeparatorSpacingSize } from 'discord.js';
import type { BotCommand } from '../core/types';
import { getComponentsSession } from '../components/sessions';
import { audit } from '../database/repositories';
// Components V2: uses the official IsComponentsV2 flag and ContainerBuilder/TextDisplayBuilder.
// Supported in this implementation: Container, Text Display, Separator, Section-like text
// blocks, and Action Row buttons added via the session buttons below.
// String/User/Role/Mentionable/Channel selects and Media Gallery are validated as
// unsupported-in-this-builder and explained in README (limitation), rather than
// silently substituted with embeds.
const componentsCmd: BotCommand = {
  requiredAccess: 'administrator',
  data: new SlashCommandBuilder().setName('components').setDescription('Build and send Components V2 messages.')
    .addSubcommand(s => s.setName('create').setDescription('Start a new Components V2 session.'))
    .addSubcommand(s => s.setName('edit').setDescription('Edit a Components V2 message.').addStringOption(o => o.setName('message_id').setDescription('Message ID').setRequired(true)).addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)))
    .addSubcommand(s => s.setName('preview').setDescription('Preview the current Components V2 draft.'))
    .addSubcommand(s => s.setName('send').setDescription('Send the current Components V2 draft.').addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true))),
  execute: async (i) => {
    const sub = i.options.getSubcommand(); const s = getComponentsSession(i.guildId!, i.user.id);
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId('comp:add-text').setLabel('Add text').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('comp:add-separator').setLabel('Add separator').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('comp:preview').setLabel('Preview').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('comp:send').setLabel('Send').setStyle(ButtonStyle.Success),
    );
    const build = () => {
      const container = new ContainerBuilder();
      for (const b of s.blocks) {
        if (b.type === 'text') container.addTextDisplayComponents(new TextDisplayBuilder().setContent(b.text || ''));
        else if (b.type === 'separator') container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Large));
      }
      if (!s.blocks.length) container.addTextDisplayComponents(new TextDisplayBuilder().setContent('Empty Components V2 message — add text first.'));
      return container;
    };
    if (sub === 'create') { s.blocks = []; await i.reply({ content: 'Components V2 session started. Add text blocks, then Preview or Send. Select menus and Media Gallery are not yet supported in this builder — see README § Limitations.', components: [row], ephemeral: true }); return; }
    if (sub === 'preview') { await i.reply({ components: [build()], flags: MessageFlags.IsComponentsV2, ephemeral: true }); return; }
    if (sub === 'send') {
      const ch = i.options.getChannel('channel', true);
      if (!('send' in ch)) { await i.reply({ content: 'Cannot send to that channel type.', ephemeral: true }); return; }
      if (!s.blocks.length) { await i.reply({ content: 'Add at least one text block before sending.', ephemeral: true }); return; }
      const msg = await (ch as import('discord.js').TextChannel).send({ components: [build()], flags: MessageFlags.IsComponentsV2 });
      audit(i.guildId, i.user.id, 'COMPONENTS_SEND', 'success', { detail: `channel=${ch.id} message=${msg.id}` });
      await i.reply({ content: `Components V2 message sent to <#${ch.id}> (message ${msg.id}).`, ephemeral: true }); return;
    }
    if (sub === 'edit') {
      const channel = i.options.getChannel('channel', true); const messageId = i.options.getString('message_id', true);
      const msg = await (channel as import('discord.js').TextChannel).messages.fetch(messageId).catch(() => null);
      if (!msg || !msg.editable) { await i.reply({ content: 'That message cannot be edited by the bot.', ephemeral: true }); return; }
      s.channelId = channel.id; s.messageId = messageId;
      await i.reply({ content: 'Edit session loaded for that message. Use Add text / Add separator, then Send will update it (use the Send button on the preview, or /components send to send a new copy). Note: editing a V2 message replaces its components with the current draft.', components: [row], ephemeral: true }); return;
    }
  },
};
export const componentsCommands: BotCommand[] = [componentsCmd];
