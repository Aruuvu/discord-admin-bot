import type { Collection } from 'discord.js';
import type { BotCommand } from './types';
import { moderationCommands } from '../commands/moderation';
import { warningCommands } from '../commands/warnings';
import { caseCommands } from '../commands/cases';
import { utilityCommands } from '../commands/utilities';
import { embedCommands } from '../commands/embed';
import { componentsCommands } from '../commands/components';
import { webhookCommands } from '../commands/webhook';
import { honeypotCommands } from '../commands/honeypot';
import { dmCommands } from '../commands/dm';
import { appstatusCommands } from '../commands/appstatus';
import { logCommands } from '../commands/logs';
import { staffCommands } from '../commands/staff';
import { roleCommands } from '../commands/roles';
export const allCommands: BotCommand[] = [
  ...moderationCommands, ...warningCommands, ...caseCommands, ...utilityCommands,
  ...embedCommands, ...componentsCommands, ...webhookCommands, ...honeypotCommands,
  ...dmCommands, ...appstatusCommands, ...logCommands, ...staffCommands, ...roleCommands,
];
export function loadCommands(collection: Collection<string, BotCommand>): void {
  for (const c of allCommands) {
    const name = c.data.name;
    if (collection.has(name)) throw new Error(`Duplicate command name: ${name}`);
    collection.set(name, c);
  }
}
export function commandJson(): unknown[] { return allCommands.map((c) => c.data.toJSON()); }
