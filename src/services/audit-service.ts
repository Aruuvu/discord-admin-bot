import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import { audit, getGuildConfig } from '../database/repositories';
export async function logToChannel(client: Client, guildId: string, embed: EmbedBuilder): Promise<void> {
  const cfg = getGuildConfig(guildId); if (!cfg?.log_channel_id) return;
  try {
    const ch = await client.channels.fetch(cfg.log_channel_id);
    if (ch && ch.isTextBased() && (ch as TextChannel).isTextBased()) await (ch as TextChannel).send({ embeds: [embed] });
  } catch { /* log channel missing/unreachable: do not crash */ }
}
export function auditEmbed(title: string, fields: { name: string; value: string }[]): EmbedBuilder {
  return new EmbedBuilder().setTitle(title).addFields(fields).setTimestamp(new Date()).setColor(0x5865f2);
}
export { audit };
