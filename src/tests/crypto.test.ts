import { describe, it, expect } from 'vitest';
import { encryptSecret, decryptSecret, redactWebhookUrl } from '../utils/crypto';
describe('webhook token encryption', () => {
  it('round-trips', () => { const enc = encryptSecret('fake-webhook-token-123'); expect(enc).not.toContain('fake-webhook-token-123'); expect(decryptSecret(enc)).toBe('fake-webhook-token-123'); });
  it('redacts webhook URLs', () => { expect(redactWebhookUrl('https://discord.com/api/webhooks/123/abc-secret')).toContain('<token-redacted>'); expect(redactWebhookUrl('https://discord.com/api/webhooks/123/abc-secret')).not.toContain('abc-secret'); });
});
