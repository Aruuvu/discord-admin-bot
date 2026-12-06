import { REST, Routes } from 'discord.js';
import { loadConfig } from './core/config';
import { commandJson } from './core/command-loader';
async function main(): Promise<void> {
  const config = loadConfig();
  const rest = new REST({ version: '10' }).setToken(config.token);
  const body = commandJson();
  if (config.guildId) {
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body });
    console.log(`Registered ${body.length} commands in guild ${config.guildId} (instant).`);
  } else {
    await rest.put(Routes.applicationCommands(config.clientId), { body });
    console.log(`Registered ${body.length} global commands (propagation can take up to ~1 hour).`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
