import type { GetSignalsOptions, Signal } from './types.ts';

/**
 * The shared tail of a `getSignals`: apply `since`, sort newest first, apply
 * `limit` (15 by default, the feed's page).
 */
export function newestPage(signals: readonly Signal[], options: GetSignalsOptions): Signal[] {
  const since = options.since;
  const filtered = since === undefined ? [...signals] : signals.filter((s) => s.timestamp > since);
  return filtered.sort((a, b) => b.timestamp - a.timestamp).slice(0, options.limit ?? 15);
}
