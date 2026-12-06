export function isValidUrl(v: string): boolean { try { const u = new URL(v); return u.protocol === 'http:' || u.protocol === 'https:'; } catch { return false; } }
export function isStreamingUrl(v: string): boolean {
  if (!isValidUrl(v)) return false;
  try { const u = new URL(v); return u.hostname === 'twitch.tv' || u.hostname.endsWith('.twitch.tv') || u.hostname === 'youtube.com' || u.hostname.endsWith('.youtube.com') || u.hostname === 'youtu.be'; } catch { return false; }
}
export function clampText(v: string, max: number): { ok: boolean; error?: string } {
  return v.length <= max ? { ok: true } : { ok: false, error: `Text is ${v.length} characters; the limit is ${max}. Please shorten it instead of truncating.` };
}
export function validateEmbed(e: { title?: string; description?: string; fields?: { name: string; value: string }[] }): string[] {
  const errs: string[] = [];
  if (e.title && e.title.length > 256) errs.push('Title exceeds 256 characters.');
  if (e.description && e.description.length > 4096) errs.push('Description exceeds 4096 characters.');
  if (!e.title && !e.description && !(e.fields?.length)) errs.push('An embed needs a title, description, or at least one field.');
  if ((e.fields?.length || 0) > 25) errs.push('Embeds support at most 25 fields.');
  for (const f of e.fields || []) {
    if (!f.name || f.name.length > 256) errs.push('A field name is empty or exceeds 256 characters.');
    if (!f.value || f.value.length > 1024) errs.push('A field value is empty or exceeds 1024 characters.');
  }
  const total = (e.title?.length || 0) + (e.description?.length || 0) + (e.fields || []).reduce((a, f) => a + f.name.length + f.value.length, 0);
  if (total > 6000) errs.push('Total embed length exceeds 6000 characters.');
  return errs;
}
