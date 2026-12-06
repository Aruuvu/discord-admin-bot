import { Collection, type Client, type Interaction } from 'discord.js';
import type { BotCommand } from '../core/types';
import { hasAccess } from '../services/permission-service';
import { UNAUTHORIZED_MESSAGE } from '../core/config';
import { handleButton } from '../components/buttons';
import { handleModal } from '../components/modals';
import { handleSelectMenu } from '../components/select-menus';
import { logError, userErrorMessage } from '../utils/errors';
export function registerInteractionHandler(client: Client, commands: Collection<string, BotCommand>): void {
  client.on('interactionCreate', async (interaction: Interaction) => {
    try {
      if (interaction.isChatInputCommand()) {
        const cmd = commands.get(interaction.commandName);
        if (!cmd) { await interaction.reply({ content: 'Unknown command.', ephemeral: true }); return; }
        if (!interaction.guild || !interaction.member) { await interaction.reply({ content: 'This bot only works in servers.', ephemeral: true }); return; }
        // Server-side revalidation on every execution (never trust the picker).
        const member = interaction.member as import('discord.js').GuildMember;
        if (!hasAccess(member, cmd.requiredAccess)) { await interaction.reply({ content: UNAUTHORIZED_MESSAGE, ephemeral: true }); return; }
        await cmd.execute(interaction); return;
      }
      if (interaction.isButton()) { await handleButton(interaction); return; }
      if (interaction.isModalSubmit()) { await handleModal(interaction); return; }
      if (interaction.isStringSelectMenu()) { await handleSelectMenu(interaction); return; }
    } catch (e) {
      logError('interactionCreate', e);
      try {
        if (interaction.isRepliable()) {
          if (interaction.replied || interaction.deferred) await interaction.followUp({ content: userErrorMessage(e), ephemeral: true });
          else await interaction.reply({ content: userErrorMessage(e), ephemeral: true });
        }
      } catch { /* ignore */ }
    }
  });
}
