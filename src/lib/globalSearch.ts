import { curatedGroup } from '../groups/curated.ts';
import type { SourceId, SubjectResult } from '../providers/types.ts';

/**
 * Shaping one search across every source into sections.
 *
 * Each source answers on its own, so the screen keeps a result list per
 * source and rebuilds the sections whenever one arrives. Pure, so the order,
 * the cap and the de-duplication are unit-tested without a network.
 */

/** Below this, a term matches too much to be worth sending anywhere. */
export const MIN_TERM = 2;

/** Rows per source before the section is cut. */
export const PER_SOURCE = 6;

export interface SearchSection {
  /** A source id, or `groups` for hand-picked groups that span sources. */
  key: SourceId | 'groups';
  data: SubjectResult[];
}

/** Whether a typed term is long enough to search. */
export function searchable(term: string): boolean {
  return term.trim().length >= MIN_TERM;
}

/**
 * Sections in `order`, each capped at `perSource`, with curated groups lifted
 * into one `groups` section first.
 *
 * A curated group (the Trump circle) is found from every source it spans, so
 * without this it would appear once per source. The first result seen for a
 * group stands for it; opening it shows the whole group either way.
 */
export function buildSections(
  results: Partial<Record<SourceId, SubjectResult[]>>,
  order: readonly SourceId[],
  perSource = PER_SOURCE,
): SearchSection[] {
  const groups: SubjectResult[] = [];
  const seenGroups = new Set<string>();
  const sections: SearchSection[] = [];

  for (const source of order) {
    const own: SubjectResult[] = [];
    const seen = new Set<string>();
    for (const result of results[source] ?? []) {
      const group = curatedGroup(result.source, result.handle);
      if (group) {
        if (!seenGroups.has(group.id)) {
          seenGroups.add(group.id);
          groups.push(result);
        }
        continue;
      }
      const key = result.handle.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      own.push(result);
    }
    if (own.length > 0) sections.push({ key: source, data: own.slice(0, perSource) });
  }

  return groups.length > 0 ? [{ key: 'groups', data: groups }, ...sections] : sections;
}
