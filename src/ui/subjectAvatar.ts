import { getProvider } from '@/providers/registry';
import type { SourceId } from '@/providers/types';
import type { GlyphSpec } from './components/Glyph';
import { subjectGlyph } from './groupGlyph';

/** Sources whose subjects are drawn by a company or firm logo, not a face. */
const LOGO_SOURCES: ReadonlySet<SourceId> = new Set(['stocks', 'insider', 'funds']);

/**
 * Everything `Avatar` needs to draw a subject, decided in one place.
 *
 * The image comes from the provider's handle-derived URL when it has one, so a
 * subject followed before its source learned to supply logos still gets one;
 * the stored snapshot is the fallback. Logos sit square on a light plate, and
 * the glyph stands in for anything with no image, or whose image fails.
 */
/** The White House, drawn: every policy signal is posted by it. */
const WHITE_HOUSE: GlyphSpec = { family: 'mark', name: 'white-house' };

/**
 * The navy of the White House's own avatar (sampled, #0A2359), with the
 * building in white: 15:1. Kept in every mode, so it reads as theirs.
 */
export const WHITE_HOUSE_PLATE = { fill: '#0A2359', ink: '#FFFFFF' } as const;

/**
 * The avatar for a signal's poster, which is not always its subject.
 *
 * A policy watch ("Executive Orders", "“tariff” in presidential actions") is
 * a subject, but every card it produces is posted by The White House, and the
 * card says so beside the avatar. So the card shows the White House, while a
 * list of watches keeps one glyph per watch to tell them apart.
 */
export function actorAvatar(
  source: SourceId,
  handle: string,
  storedUri?: string | null,
): ReturnType<typeof subjectAvatar> & { plate?: { fill: string; ink: string } } {
  if (source === 'policy') {
    return { uri: null, glyph: WHITE_HOUSE, square: false, logo: false, plate: WHITE_HOUSE_PLATE };
  }
  return subjectAvatar(source, handle, storedUri);
}

export function subjectAvatar(
  source: SourceId,
  handle: string,
  storedUri?: string | null,
): { uri: string | null; glyph?: GlyphSpec; square: boolean; logo: boolean } {
  const derived = getProvider(source).subjectAvatarUrl?.(handle) ?? null;
  const isLogo = LOGO_SOURCES.has(source);
  return {
    uri: derived ?? storedUri ?? null,
    glyph: subjectGlyph(source, handle)?.glyph,
    square: isLogo,
    logo: isLogo,
  };
}
