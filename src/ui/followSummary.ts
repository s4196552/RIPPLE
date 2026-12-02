// Relative `.ts` imports, so `node --test` can load this without the bundler.
import { curatedGroup, type CuratedGroup } from '../groups/curated.ts';
import type { SourceId } from '../providers/types.ts';
import type { WatchedSubject } from '../store/watchlist.ts';

/** One line of "What you follow" on the Profile tab. */
export interface FollowLine {
  key: string;
  /** A source's follows, or a curated group (one follow, several sources). */
  source: SourceId | null;
  group: CuratedGroup | null;
  count: number;
  muted: number;
  /** The soonest a timed mute in this line runs out, if any. */
  nextUnmute: number | null;
}

export interface FollowSummary {
  /** Follows as a person counts them: a curated group is one. */
  total: number;
  muted: number;
  lines: FollowLine[];
}

/**
 * The watchlist counted the way the Profile tab says it: per source, with a
 * curated group as one follow of its own however many sources it spans.
 */
export function followSummary(subjects: readonly WatchedSubject[], order: readonly SourceId[]): FollowSummary {
  const bySource = new Map<SourceId, WatchedSubject[]>();
  const byGroup = new Map<string, { group: CuratedGroup; parts: WatchedSubject[] }>();

  for (const s of subjects) {
    const group = curatedGroup(s.source, s.handle);
    if (group) {
      const entry = byGroup.get(group.id) ?? { group, parts: [] };
      entry.parts.push(s);
      byGroup.set(group.id, entry);
    } else {
      bySource.set(s.source, [...(bySource.get(s.source) ?? []), s]);
    }
  }

  const soonest = (items: readonly WatchedSubject[]): number | null => {
    const ends = items.filter((s) => s.muted && s.mutedUntil != null).map((s) => s.mutedUntil as number);
    return ends.length > 0 ? Math.min(...ends) : null;
  };

  const lines: FollowLine[] = [];
  for (const source of order) {
    const items = bySource.get(source);
    if (!items?.length) continue;
    lines.push({
      key: source,
      source,
      group: null,
      count: items.length,
      muted: items.filter((s) => s.muted).length,
      nextUnmute: soonest(items),
    });
  }
  for (const { group, parts } of byGroup.values()) {
    const muted = parts.every((p) => p.muted);
    lines.push({
      key: `group:${group.id}`,
      source: null,
      group,
      count: 1,
      muted: muted ? 1 : 0,
      nextUnmute: muted ? soonest(parts) : null,
    });
  }

  return {
    total: lines.reduce((n, l) => n + l.count, 0),
    muted: lines.reduce((n, l) => n + l.muted, 0),
    lines,
  };
}
