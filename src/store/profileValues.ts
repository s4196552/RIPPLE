/**
 * The pure half of `./profile.ts`, split out so it can be tested without
 * AsyncStorage — the same split as `./preferenceValues.ts`.
 */

/**
 * A stored avatar URI, or null when it is not one this app writes: a file in
 * its own storage on native, or an image data URI on web. Anything else — a
 * remote URL, a hand-edited blob — would make the app fetch or render
 * something the user never chose.
 */
export function cleanAvatarUri(persisted: unknown): string | null {
  const uri = (persisted as { avatarUri?: unknown } | null)?.avatarUri;
  if (typeof uri !== 'string') return null;
  return /^(file:|data:image\/(jpeg|png|webp);base64,)/.test(uri) ? uri : null;
}

/**
 * A stored "last backed up" time, or null when there is none or it is not a
 * plausible moment (missing, not a number, or in the future).
 */
export function cleanBackupAt(persisted: unknown, now: number = Date.now()): number | null {
  const at = (persisted as { lastBackupAt?: unknown } | null)?.lastBackupAt;
  return typeof at === 'number' && Number.isFinite(at) && at > 0 && at <= now ? at : null;
}
