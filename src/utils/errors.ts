export function logError(context: string, err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  // Never log tokens/secrets: only context + message (Discord errors do not contain tokens).
  console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', context, message: msg }));
}
export function userErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    if (/Missing Permissions/i.test(err.message)) return 'I do not have permission to do that. Check my role position and permissions.';
    if (/Unknown (Member|User|Channel|Message)/i.test(err.message)) return 'That user, channel, or message could not be found.';
    if (/rate limit/i.test(err.message)) return 'Discord rate-limited the request. Please try again shortly.';
  }
  return 'Something went wrong while handling that request. No action was completed.';
}
