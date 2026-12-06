import { GuildMember, User } from 'discord.js';
export type DmStatus = 'sent' | 'blocked' | 'failed' | 'not_attempted';
export async function sendModerationDm(user: User, guildName: string, action: string, reason: string, moderatorLabel: string, durationText: string | null, caseId: string): Promise<DmStatus> {
  const lines = [
    `You received a moderation action in **${guildName}**.`,
    `**Action:** ${action}`, `**Reason:** ${reason}`,
    ...(durationText ? [`**Duration:** ${durationText}`] : []),
    `**Moderator:** ${moderatorLabel}`, `**Case ID:** ${caseId}`,
    `**Date:** ${new Date().toUTCString()}`,
    'Please review the server rules or contact staff through an approved server channel if you need clarification.',
  ];
  try { await user.send(lines.join('\n')); return 'sent'; }
  catch (e) { const m = (e as Error)?.message || ''; return /50007|Cannot send messages to this user/i.test(m) ? 'blocked' : 'failed'; }
}
export async function sendDm(user: User, text: string): Promise<DmStatus> {
  try { await user.send(text); return 'sent'; } catch (e) { const m = (e as Error)?.message || ''; return /50007/i.test(m) ? 'blocked' : 'failed'; }
}
export type { GuildMember };
