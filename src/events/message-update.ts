import type { Client } from 'discord.js';
// Spec §6: a message edit is NOT a new Honey Pot violation unless explicitly enabled.
// There is no such enable flag in the current config, so edits are intentionally ignored.
export function registerMessageUpdate(_client: Client): void { /* intentionally no-op */ }
