import type { Signal } from '../providers/types.ts';

/**
 * What the feed draws within a day: a card per signal, except that several
 * Congress trades by one member on one day become a single card.
 *
 * A periodic transaction report often lists a dozen trades. As a card each,
 * they repeated the member's photo, name and seat a dozen times and pushed
 * everyone else off the screen. Grouped, the member is said once and each
 * trade is a row.
 *
 * Only `import type`, so this is unit-tested with no React and no network.
 */
export type FeedItem =
  | { kind: 'signal'; key: string; signal: Signal }
  | { kind: 'filer'; key: string; signals: Signal[] };

/** Trades it takes before a member's day becomes one card. */
export const FILER_GROUP_MIN = 2;

/**
 * Which member a Congress trade card belongs to, or null for anything that is
 * not one (a filing with no trades read from it, any other source).
 *
 * By the trader's name rather than `actor.handle`: under a party subject the
 * handle is the party, and every member in it would group together.
 */
export function filerKey(signal: Signal): string | null {
  if (signal.source !== 'congress' || !signal.trade || !signal.ticker) return null;
  const who = (signal.trade.traderName || signal.actor.displayName).trim().toLowerCase();
  return who ? `congress|${who}` : null;
}

/**
 * One day's signals as feed items, in the order given.
 *
 * A member's group sits where their newest trade was, and holds all of that
 * day's trades in their original order, so nothing is re-sorted.
 */
export function groupFilers(signals: readonly Signal[], min = FILER_GROUP_MIN): FeedItem[] {
  const byFiler = new Map<string, Signal[]>();
  for (const s of signals) {
    const key = filerKey(s);
    if (key) byFiler.set(key, [...(byFiler.get(key) ?? []), s]);
  }

  const placed = new Set<string>();
  const items: FeedItem[] = [];
  for (const s of signals) {
    const key = filerKey(s);
    const group = key ? byFiler.get(key) : undefined;
    if (!key || !group || group.length < min) {
      items.push({ kind: 'signal', key: s.id, signal: s });
      continue;
    }
    if (placed.has(key)) continue;
    placed.add(key);
    items.push({ kind: 'filer', key: `filer:${key}:${group[0]!.id}`, signals: group });
  }
  return items;
}
