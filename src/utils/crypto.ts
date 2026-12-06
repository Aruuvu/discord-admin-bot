import crypto from 'node:crypto';
// AES-256-GCM for stored webhook tokens. Key must be 64 hex chars in WEBHOOK_ENCRYPTION_KEY.
// Fallback (only if no key is configured) derives a key from DISCORD_TOKEN so the
// bot still functions in dev; production MUST set WEBHOOK_ENCRYPTION_KEY (see README).
function getKey(): Buffer {
  const hex = process.env.WEBHOOK_ENCRYPTION_KEY?.trim();
  if (hex) { const b = Buffer.from(hex, 'hex'); if (b.length === 32) return b; throw new Error('WEBHOOK_ENCRYPTION_KEY must be 64 hex characters (32 bytes).'); }
  const token = process.env.DISCORD_TOKEN || 'dev-fallback';
  return crypto.scryptSync(token, 'discord-admin-bot-webhook-salt', 32);
}
export function encryptSecret(plain: string): string {
  const key = getKey(); const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `${iv.toString('hex')}:${c.getAuthTag().toString('hex')}:${enc.toString('hex')}`;
}
export function decryptSecret(stored: string): string {
  const [ivH, tagH, encH] = stored.split(':'); if (!ivH || !tagH || !encH) throw new Error('Invalid encrypted value.');
  const key = getKey(); const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivH, 'hex'));
  d.setAuthTag(Buffer.from(tagH, 'hex'));
  return Buffer.concat([d.update(Buffer.from(encH, 'hex')), d.final()]).toString('utf8');
}
export function redactWebhookUrl(url: string): string { return url.replace(/\/webhooks\/\d+\/[^/\s]+/, '/webhooks/<id>/<token-redacted>'); }
