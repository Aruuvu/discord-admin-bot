import { Client, Collection, GatewayIntentBits } from 'discord.js';
import { loadConfig } from './core/config';
import { getDb } from './database/connection';
import { loadCommands } from './core/command-loader';
import { onReady } from './events/ready';
import { registerInteractionHandler } from './events/interaction-create';
import { registerMessageCreate } from './events/message-create';
import { registerMessageUpdate } from './events/message-update';
import { closeDb } from './database/connection';
import type { BotCommand } from './core/types';

async function main(): Promise<void> {
  const config = loadConfig();
  // Initialise DB (runs migrations) before login so a bad DB fails fast, not mid-command.
  getDb(config.databasePath);
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers, // privileged: needed for role-hierarchy checks
      GatewayIntentBits.GuildMessages, // needed for Honey Pot monitoring
      GatewayIntentBits.MessageContent, // privileged: Honey Pot only needs channel/author, but content intent is requested for future automod; see README
      GatewayIntentBits.GuildModeration,
    ],
  });
  const commands = new Collection<string, BotCommand>();
  loadCommands(commands);
  onReady(client, config);
  registerInteractionHandler(client, commands);
  registerMessageCreate(client);
  registerMessageUpdate(client);
  const shutdown = async () => { console.log('Shutting down…'); try { client.destroy(); } catch { /* ignore */ } closeDb(); process.exit(0); };
  process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
  await client.login(config.token);
}
main().catch((e) => { console.error('Fatal startup error:', e instanceof Error ? e.message : e); process.exit(1); });
