import { describe, it, expect } from 'vitest';
import { validateEmbed, isStreamingUrl, isValidUrl } from '../utils/validation';
describe('validateEmbed', () => {
  it('rejects empty embeds', () => { expect(validateEmbed({})).toContain('An embed needs a title, description, or at least one field.'); });
  it('accepts a valid embed', () => { expect(validateEmbed({ title: 'Hi', description: 'Hello' })).toEqual([]); });
  it('rejects oversize title', () => { expect(validateEmbed({ title: 'x'.repeat(257) }).length).toBeGreaterThan(0); });
  it('rejects >25 fields', () => { expect(validateEmbed({ fields: Array.from({ length: 26 }, () => ({ name: 'n', value: 'v' })) }).length).toBeGreaterThan(0); });
});
describe('urls', () => {
  it('validates streaming URLs', () => { expect(isStreamingUrl('https://twitch.tv/someone')).toBe(true); expect(isStreamingUrl('https://www.youtube.com/watch?v=x')).toBe(true); expect(isStreamingUrl('https://example.com/stream')).toBe(false); expect(isStreamingUrl('not a url')).toBe(false); });
  it('validates urls', () => { expect(isValidUrl('https://example.com')).toBe(true); expect(isValidUrl('ftp://x')).toBe(false); });
});
