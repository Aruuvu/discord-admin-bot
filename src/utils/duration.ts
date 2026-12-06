// Parse durations like "10m", "1h", "7d", "90s", "1h30m", or plain seconds.
// Discord timeout max is 28 days (2,419,200 seconds).
export const MAX_TIMEOUT_SECONDS = 28 * 24 * 60 * 60;
export const MAX_DELETE_MESSAGE_SECONDS = 604800;
export function parseDuration(input: string): number | null {
  if (!input) return null;
  const s = input.trim().toLowerCase();
  if (/^\d+$/.test(s)) { const n = Number(s); return n > 0 ? n : null; }
  const re = /(\d+)\s*([smhdw])/g; let m: RegExpExecArray | null; let total = 0; let found = false;
  while ((m = re.exec(s)) !== null) { found = true; const n = Number(m[1]); const u = m[2];
    total += u === 's' ? n : u === 'm' ? n * 60 : u === 'h' ? n * 3600 : u === 'd' ? n * 86400 : n * 604800; }
  if (!found) return null;
  // Ensure the whole string was consumed by number+unit tokens
  if (s.replace(/(\d+)\s*([smhdw])/g, '').trim() !== '') return null;
  return total > 0 ? total : null;
}
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const d = Math.floor(seconds / 86400); const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60); const s = seconds % 60;
  const parts: string[] = [];
  if (d) parts.push(`${d}d`); if (h) parts.push(`${h}h`); if (m) parts.push(`${m}m`); if (s) parts.push(`${s}s`);
  return parts.join(' ') || '0s';
}
export function isValidTimeout(seconds: number): boolean { return Number.isInteger(seconds) && seconds > 0 && seconds <= MAX_TIMEOUT_SECONDS; }
