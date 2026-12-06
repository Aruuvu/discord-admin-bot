import { SlashCommandBuilder } from 'discord.js';
import type { BotCommand } from '../core/types';
import { getSavedPresence, savePresence, applyPresence, defaultPresence } from '../services/presence-service';
import { audit } from '../database/repositories';
import { isStreamingUrl } from '../utils/validation';
const appstatus: BotCommand = {
  requiredAccess: 'bot_owner',
  data: new SlashCommandBuilder().setName('appstatus').setDescription('Manage global bot presence (Bot Owner only).')
    .addSubcommand(s => s.setName('set').setDescription('Set presence status and activity.')
      .addStringOption(o => o.setName('status').setDescription('Presence status').setRequired(true).addChoices({ name: 'online', value: 'online' }, { name: 'idle', value: 'idle' }, { name: 'dnd', value: 'dnd' }, { name: 'invisible', value: 'invisible' }))
      .addStringOption(o => o.setName('activity_type').setDescription('Activity type').setRequired(true).addChoices({ name: 'playing', value: 'playing' }, { name: 'streaming', value: 'streaming' }, { name: 'listening', value: 'listening' }, { name: 'watching', value: 'watching' }, { name: 'competing', value: 'competing' }, { name: 'none', value: 'none' }))
      .addStringOption(o => o.setName('activity_text').setDescription('Activity text').setMaxLength(128))
      .addStringOption(o => o.setName('streaming_url').setDescription('Streaming URL (required for streaming)'))
      .addStringOption(o => o.setName('details').setDescription('Rich Presence details line (shown under the activity)').setMaxLength(128))
      .addStringOption(o => o.setName('state').setDescription('Rich Presence state line').setMaxLength(128))
      .addStringOption(o => o.setName('large_image').setDescription('Rich Presence large icon: Art Asset key from Developer Portal, or image URL').setMaxLength(300))
      .addStringOption(o => o.setName('large_text').setDescription('Tooltip for the large icon').setMaxLength(128))
      .addStringOption(o => o.setName('small_image').setDescription('Rich Presence small icon: Art Asset key or image URL').setMaxLength(300))
      .addStringOption(o => o.setName('small_text').setDescription('Tooltip for the small icon').setMaxLength(128)))
    .addSubcommand(s => s.setName('view').setDescription('View the current presence configuration.'))
    .addSubcommand(s => s.setName('reset').setDescription('Restore the default presence.')),
  execute: async (i) => {
    const sub = i.options.getSubcommand();
    if (sub === 'view') { const p = getSavedPresence() ?? defaultPresence(); await i.reply({ content: `Presence: status **${p.status}**, activity **${p.activityType}**${p.activityText ? ` — "${p.activityText}"` : ''}${p.streamingUrl ? ` (${p.streamingUrl})` : ''}${p.details ? `\nDetails: ${p.details}` : ''}${p.state ? `\nState: ${p.state}` : ''}${p.largeImage ? `\nLarge icon: ${p.largeImage}${p.largeText ? ` (${p.largeText})` : ''}` : ''}${p.smallImage ? `\nSmall icon: ${p.smallImage}${p.smallText ? ` (${p.smallText})` : ''}` : ''}\n\nNote: a plain activity is text-only. An icon only shows if Discord recognises the game name, or if you set a Rich Presence large/small image from Art Assets uploaded in the Developer Portal.`, ephemeral: true }); return; }
    if (sub === 'reset') { const p = defaultPresence(); savePresence(p); applyPresence(i.client, p); audit(null, i.user.id, 'PRESENCE_RESET', 'success'); await i.reply({ content: 'Presence reset to the configured default.', ephemeral: true }); return; }
    const status = i.options.getString('status', true); const activityType = i.options.getString('activity_type', true);
    const activityText = i.options.getString('activity_text') ?? ''; const streamingUrl = i.options.getString('streaming_url');
    const prev = getSavedPresence() ?? defaultPresence();
    const details = i.options.getString('details') ?? prev.details ?? '';
    const state = i.options.getString('state') ?? prev.state ?? '';
    const largeImage = i.options.getString('large_image') ?? prev.largeImage ?? null;
    const largeText = i.options.getString('large_text') ?? prev.largeText ?? null;
    const smallImage = i.options.getString('small_image') ?? prev.smallImage ?? null;
    const smallText = i.options.getString('small_text') ?? prev.smallText ?? null;
    if (activityType === 'streaming') {
      if (!streamingUrl || !isStreamingUrl(streamingUrl)) { await i.reply({ content: 'Streaming requires a valid Twitch or YouTube URL.', ephemeral: true }); return; }
      if (!activityText) { await i.reply({ content: 'Streaming requires activity text.', ephemeral: true }); return; }
    }
    if (activityType !== 'none' && !activityText && activityType !== 'streaming') { /* activity text optional for non-streaming */ }
    const p = { status, activityType, activityText, streamingUrl: streamingUrl ?? null, details, state, largeImage, largeText, smallImage, smallText };
    savePresence(p); applyPresence(i.client, p);
    audit(null, i.user.id, 'PRESENCE_SET', 'success', { detail: `status=${status} activity=${activityType} text=${activityText}` });
    await i.reply({ content: `Presence updated: **${status}** / **${activityType}**${activityText ? ` — "${activityText}"` : ''}${largeImage ? `\nLarge icon: ${largeImage}` : '\nTip: no icon is set — a plain activity is text-only. Upload an image in Developer Portal > Rich Presence > Art Assets, then set large_image to its key.'}. Saved and will be restored on restart.`, ephemeral: true });
  },
};
export const appstatusCommands: BotCommand[] = [appstatus];
