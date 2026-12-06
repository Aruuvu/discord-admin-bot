export function esc(s: string): string { return s.replace(/([\\*_`~|<>@])/g, '\\$1'); }
export function fmtTs(date: Date): string { return `<t:${Math.floor(date.getTime() / 1000)}:F>`; }
export function caseIdDisplay(id: string): string { return `\`${id}\``; }
export function truncate(s: string, max: number): string { return s.length <= max ? s : s.slice(0, max - 3) + '...'; }
