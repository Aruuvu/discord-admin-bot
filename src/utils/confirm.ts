import { ActionRowBuilder, ButtonBuilder, ButtonStyle, type ChatInputCommandInteraction } from 'discord.js';
import { newPendingId, pendingActions, type PendingAction } from '../core/types';
import { CONFIRM_EXPIRY_MS } from '../core/config';
export async function askConfirmation(interaction: ChatInputCommandInteraction, summary: string, action: Omit<PendingAction, 'id' | 'expiresAt' | 'used'>): Promise<void> {
  const id = newPendingId();
  pendingActions.set(id, { ...action, id, expiresAt: Date.now() + CONFIRM_EXPIRY_MS, used: false });
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`confirm:${id}`).setLabel('Confirm').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`cancel:${id}`).setLabel('Cancel').setStyle(ButtonStyle.Secondary),
  );
  await interaction.reply({ content: `${summary}\n\nThis confirmation expires in ${Math.round(CONFIRM_EXPIRY_MS / 60000)} minute(s). Clicking Confirm twice will not run it twice.`, components: [row], ephemeral: true });
}
export function takePending(id: string): PendingAction | null {
  const p = pendingActions.get(id); if (!p) return null;
  if (p.used || Date.now() > p.expiresAt) { pendingActions.delete(id); return null; }
  p.used = true; pendingActions.delete(id); return p;
}
export function cancelPending(id: string): boolean { return pendingActions.delete(id); }
