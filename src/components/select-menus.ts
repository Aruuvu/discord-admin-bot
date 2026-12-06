import type { StringSelectMenuInteraction } from 'discord.js';
export async function handleSelectMenu(i: StringSelectMenuInteraction): Promise<void> {
  // No select menus are currently registered by commands; this handler exists
  // so future Components V2 selects have a validated entry point.
  await i.reply({ content: 'That select menu is not supported by this bot.', ephemeral: true });
}
