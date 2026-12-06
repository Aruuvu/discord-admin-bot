import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
describe('honeypot counts (atomic, reset-aware)', () => {
  it('increments and resets after the reset window', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hp-'));
    process.env.DATABASE_PATH = path.join(dir, 'test.db');
    const { incrementCount, getCount, resetCount } = await import('../services/honeypot-service');
    expect(incrementCount('g1', 'c1', 'u1', 86400)).toBe(1);
    expect(incrementCount('g1', 'c1', 'u1', 86400)).toBe(2);
    expect(getCount('g1', 'c1', 'u1')).toBe(2);
    // reset window of 0 seconds: next increment starts over
    expect(incrementCount('g1', 'c1', 'u1', 0)).toBe(1);
    expect(resetCount('g1', 'u1')).toBeGreaterThan(0);
    expect(getCount('g1', 'c1', 'u1')).toBe(0);
    const { closeDb } = await import('../database/connection');
    closeDb();
  });
});
