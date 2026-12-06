import type { Client } from 'discord.js';
import { getSavedPresence, applyPresence, defaultPresence } from '../services/presence-service';
export function onReady(client: Client): void {
  client.once('ready', () => {
    console.log(`Logged in as ${client.user?.tag}`);
    const saved = getSavedPresence();
    applyPresence(client, saved ?? defaultPresence());
  });
}
