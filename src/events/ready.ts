import type { Client } from 'discord.js';
import { REST, Routes } from 'discord.js';
import { getSavedPresence, applyPresence, defaultPresence } from '../services/presence-service';
import { commandJson } from '../core/command-loader';
import type { AppConfig } from '../core/config';

export function onReady(client: Client, config: AppConfig): void {
  client.once('ready', async () => {
    console.log(`Logged in as ${client.user?.tag}`);
    // Register slash commands on every startup so a Railway-only deploy
    // (npm start, no manual deploy-commands step) still gets commands.
    // Guild registration is instant; global can take up to ~1 hour.
    try {
      const rest = new REST({ version: '10' }).setToken(config.token);
      const body = commandJson();
      if (config.guildId) {
        await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body });
        console.log(`Registered ${body.length} slash commands in guild ${config.guildId} (instant).`);
      } else {
        await rest.put(Routes.applicationCommands(config.clientId), { body });
        console.log(`Registered ${body.length} global slash commands (propagation can take up to ~1 hour).`);
      }
    } catch (e) {
      console.error('Failed to register slash commands:', e instanceof Error ? e.message : e);
    }
    const saved = getSavedPresence();
    applyPresence(client, saved ?? defaultPresence());
  });
}
