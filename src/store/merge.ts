import type { Actor, Signal, SourceId } from '@/providers/types';
import type { WatchedSubject } from './watchlist';

/**
 * The merge engine for the unified feed.
 *
 * Deliberately free of runtime imports — only `import type`, which compiles
 * away — so this can be unit-tested directly without a store, a network stack
 * or React Native's native modules. This is the code that decides what the user
 * actually sees, so it gets tested in isolation.
 */

/** Hard cap on retained signals, so a long session can't grow unbounded. */
export const MAX_SIGNALS = 500;

/** Watchlist entries are keyed by source + case-insensitive handle. */
export function subjectKey(source: SourceId, handle: string): string {
  return `${source}:${handle.toLowerCase()}`;
}

/** The watched subjects a card belongs to; see `Signal.owners`. */
export function ownersOf(signal: Signal): string[] {
  return signal.owners && signal.owners.length > 0
    ? signal.owners
    : [subjectKey(signal.source, signal.actor.handle)];
}

/** Each owning subject's own actor for a card; see `Signal.faces`. */
function facesOf(signal: Signal): Actor[] {
  return signal.faces && signal.faces.length > 0 ? signal.faces : [signal.actor];
}

/**
 * Whether a card belongs to this subject. Read this rather than
 * `actor.handle`: a card two subjects fetched wears only one of their faces.
 */
export function ownedBy(signal: Signal, source: SourceId, handle: string): boolean {
  return ownersOf(signal).includes(subjectKey(source, handle));
}

/**
 * Merge incoming signals into existing ones: dedupe by id, sort newest first,
 * cap.
 *
 * Two subjects can fetch the same card — a company and a group that includes
 * it. The incoming copy still wins, but it keeps every subject either copy was
 * fetched for, so the card belongs to both, and it keeps the earlier copy's
 * actor while that subject is still one of them.
 *
 * Incoming wins on an id collision — a re-fetched signal may carry corrected
 * figures. Ties on timestamp break on id so the order is total and stable;
 * without that, two filings on the same day can swap places between renders and
 * make the list jump. That matters more here than in a social feed, because
 * most of these sources are day-resolution: a dozen filings can share a
 * timestamp exactly.
 */
export function mergeSignals(
  existing: readonly Signal[],
  incoming: readonly Signal[],
): Signal[] {
  const byId = new Map<string, Signal>();

  for (const s of existing) byId.set(s.id, s);
  for (const s of incoming) {
    const prev = byId.get(s.id);
    if (!prev) {
      byId.set(s.id, s);
      continue;
    }
    const owners = [...new Set([...ownersOf(prev), ...ownersOf(s)])];
    if (owners.length === 1) {
      byId.set(s.id, s);
      continue;
    }
    // The card keeps the face it was first shown under while that subject
    // still owns it, so it does not swap between "$DJT" and the group by
    // whichever refreshed last.
    const prevActorKey = subjectKey(prev.source, prev.actor.handle);
    const keepActor = prevActorKey !== subjectKey(s.source, s.actor.handle) && ownersOf(prev).includes(prevActorKey);
    // Every owner's face rides along, the incoming one freshest, so the card
    // can show another owner's once the one it wears is unfollowed.
    const faceKey = (a: Actor) => subjectKey(s.source, a.handle);
    const faces = [...facesOf(s), ...facesOf(prev)].filter(
      (a, i, all) => all.findIndex((b) => faceKey(b) === faceKey(a)) === i,
    );
    byId.set(s.id, { ...s, actor: keepActor ? prev.actor : s.actor, owners, faces });
  }
  // After both passes, so a replaced card goes whichever side it came from.
  for (const s of incoming) {
    for (const id of s.supersedes ?? []) byId.delete(id);
  }

  return [...byId.values()]
    .sort((a, b) => b.timestamp - a.timestamp || a.id.localeCompare(b.id))
    .slice(0, MAX_SIGNALS);
}

/**
 * Drop signals whose subject is no longer being fetched — unwatched or muted.
 * Runs after every merge so removing a subject clears its signals immediately
 * rather than at the next full reload.
 */
export function pruneUnwatched(
  signals: readonly Signal[],
  subjects: readonly WatchedSubject[],
): Signal[] {
  const watched = new Set(subjects.map((s) => subjectKey(s.source, s.handle)));
  const kept: Signal[] = [];
  for (const s of signals) {
    const all = ownersOf(s);
    const owners = all.filter((k) => watched.has(k));
    if (owners.length === 0) continue;
    if (owners.length === all.length) {
      kept.push(s);
      continue;
    }
    // Forget the subjects that are gone, so a later mute is judged on the rest,
    // and stop wearing an unfollowed subject's face if another owner's is known.
    const faces = facesOf(s).filter((a) => watched.has(subjectKey(s.source, a.handle)));
    const actor = watched.has(subjectKey(s.source, s.actor.handle)) ? s.actor : (faces[0] ?? s.actor);
    kept.push({ ...s, actor, owners, faces });
  }
  return kept;
}

/**
 * Render-time filter. Hidden sources are removed here rather than at fetch time
 * so toggling a chip is instant and costs no API quota. Muted subjects are also
 * filtered as a belt-and-braces measure, covering the gap between a mute toggle
 * and the refetch it triggers.
 */
export function visibleSignals(
  signals: readonly Signal[],
  hiddenSources: readonly SourceId[],
  subjects: readonly WatchedSubject[],
): Signal[] {
  const muted = new Set(
    subjects.filter((s) => s.muted).map((s) => subjectKey(s.source, s.handle)),
  );
  const hidden = new Set(hiddenSources);

  // A card stays while any subject it belongs to is unmuted.
  return signals.filter((s) => !hidden.has(s.source) && ownersOf(s).some((k) => !muted.has(k)));
}

/**
 * A saved hide-list, brought up to a longer list of sources.
 *
 * The filter chips save "show only Congress" as every *other* source hidden,
 * so a source added later would slip into a one-source filter. A list that
 * showed exactly one of the sources it was written against was that filter,
 * and hides the new ones too; anything else is left as it was.
 */
export function hiddenWithNewSources(
  hidden: readonly SourceId[],
  knownThen: readonly SourceId[],
  now: readonly SourceId[],
): SourceId[] {
  const shown = knownThen.filter((id) => !hidden.includes(id));
  if (shown.length !== 1) return [...hidden];
  return now.filter((id) => id !== shown[0]);
}

/** Signal counts per source, for the filter chips. */
export function countBySource(signals: readonly Signal[]): Record<string, number> {
  const tally: Record<string, number> = {};
  for (const s of signals) tally[s.source] = (tally[s.source] ?? 0) + 1;
  return tally;
}

/**
 * The watchlist with every timed mute that has run out lifted, or null when
 * none has — so the caller can skip a store write, which would re-run the
 * feed's fetch-set effect for nothing.
 */
export function liftExpiredMutes(
  subjects: readonly WatchedSubject[],
  now: number,
): WatchedSubject[] | null {
  const expired = (s: WatchedSubject) => s.muted && s.mutedUntil != null && s.mutedUntil <= now;
  if (!subjects.some(expired)) return null;
  return subjects.map((s) => (expired(s) ? { ...s, muted: false, mutedUntil: null } : s));
}
