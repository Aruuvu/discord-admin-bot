import type { ChatInputCommandInteraction } from 'discord.js';
import type { RequiredAccess } from '../services/permission-service';
export interface BotCommand {
  // Structural type: accepts SlashCommandBuilder, SlashCommandSubcommandsOnlyBuilder
  // and SlashCommandOptionsOnlyBuilder (discord.js returns different builder subtypes).
  data: { name: string; toJSON: () => unknown };
  requiredAccess: RequiredAccess;
  execute: (interaction: ChatInputCommandInteraction) => Promise<void>;
}
export interface PendingAction {
  id: string; kind: string; guildId: string; actorId: string;
  targetId?: string; reason?: string; durationSeconds?: number; deleteMessageSeconds?: number;
  amount?: number; channelId?: string; webhookId?: string; dmText?: string;
  expiresAt: number; used: boolean;
}
export const pendingActions = new Map<string, PendingAction>();
export function newPendingId(): string { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
