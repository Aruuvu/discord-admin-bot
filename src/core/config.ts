import 'dotenv/config';
export interface AppConfig {
  token: string; clientId: string; guildId?: string; botOwnerId: string;
  databasePath: string; webhookEncryptionKey?: string;
  defaultStatus: string; defaultActivityType: string; defaultActivityText: string; defaultStreamingUrl: string;
  confirmExpiryMs: number; dmCooldownSeconds: number;
}
function required(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing required environment variable ${name}. See .env.example.`);
  return v;
}
export function loadConfig(): AppConfig {
  return {
    token: required('DISCORD_TOKEN'), clientId: required('DISCORD_CLIENT_ID'),
    guildId: process.env.DISCORD_GUILD_ID?.trim() || undefined,
    botOwnerId: required('BOT_OWNER_ID'),
    databasePath: process.env.DATABASE_PATH?.trim() || './data/bot.db',
    webhookEncryptionKey: process.env.WEBHOOK_ENCRYPTION_KEY?.trim() || undefined,
    defaultStatus: process.env.DEFAULT_STATUS || 'online',
    defaultActivityType: process.env.DEFAULT_ACTIVITY_TYPE || 'playing',
    defaultActivityText: process.env.DEFAULT_ACTIVITY_TEXT || '',
    defaultStreamingUrl: process.env.DEFAULT_STREAMING_URL?.trim() || '',
    confirmExpiryMs: Number(process.env.CONFIRM_EXPIRY_MS || 300000),
    dmCooldownSeconds: Number(process.env.DM_COOLDOWN_SECONDS || 30),
  };
}
export const UNAUTHORIZED_MESSAGE = 'You do not have permission to use this command. This bot is restricted to authorized server staff.';
export const CONFIRM_EXPIRY_MS = Number(process.env.CONFIRM_EXPIRY_MS || 300000);
