import { GuildMember } from 'discord.js';
import { createCase, generateCaseId } from '../database/repositories';
import { sendModerationDm, type DmStatus } from './notification-service';
import { formatDuration } from '../utils/duration';
export interface ModResult { caseId: string; dmStatus: DmStatus; }
export async function recordCase(opts: { guildId: string; targetId: string; moderatorId: string; action: string; reason: string; durationSeconds?: number | null; result?: string; dmStatus?: DmStatus }): Promise<ModResult> {
  const caseId = generateCaseId(opts.guildId);
  const expiresAt = opts.durationSeconds ? Date.now() + opts.durationSeconds * 1000 : null;
  createCase({ case_id: caseId, guild_id: opts.guildId, target_user_id: opts.targetId, moderator_user_id: opts.moderatorId, action: opts.action, reason: opts.reason, duration_seconds: opts.durationSeconds ?? null, created_at: Date.now(), expires_at: expiresAt, result: opts.result ?? 'success', dm_status: opts.dmStatus ?? 'not_attempted' });
  return { caseId, dmStatus: opts.dmStatus ?? 'not_attempted' };
}
export async function notifyTarget(member: GuildMember, action: string, reason: string, moderatorLabel: string, durationSeconds: number | null, caseId: string): Promise<DmStatus> {
  return sendModerationDm(member.user, member.guild.name, action, reason, moderatorLabel, durationSeconds ? formatDuration(durationSeconds) : null, caseId);
}
