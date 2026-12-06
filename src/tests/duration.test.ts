import { describe, it, expect } from 'vitest';
import { parseDuration, formatDuration, isValidTimeout, MAX_TIMEOUT_SECONDS } from '../utils/duration';
describe('parseDuration', () => {
  it('parses units', () => { expect(parseDuration('10m')).toBe(600); expect(parseDuration('1h')).toBe(3600); expect(parseDuration('7d')).toBe(604800); expect(parseDuration('1h30m')).toBe(5400); expect(parseDuration('90')).toBe(90); });
  it('rejects invalid input', () => { expect(parseDuration('0')).toBeNull(); expect(parseDuration('-5m')).toBeNull(); expect(parseDuration('abc')).toBeNull(); expect(parseDuration('')).toBeNull(); expect(parseDuration('10x')).toBeNull(); });
  it('formats durations', () => { expect(formatDuration(600)).toBe('10m'); expect(formatDuration(90)).toBe('1m 30s'); });
  it('validates timeout range', () => { expect(isValidTimeout(0)).toBe(false); expect(isValidTimeout(MAX_TIMEOUT_SECONDS)).toBe(true); expect(isValidTimeout(MAX_TIMEOUT_SECONDS + 1)).toBe(false); });
});
