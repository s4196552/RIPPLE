/**
 * How a policy card names its document. Free of React so `node --test` can
 * load it.
 *
 * A policy card used to lead with "The White House" and bury the order's
 * title in muted text, then repeat the document type as a badge. The title is
 * the only thing that differs between a day's orders, so it is now the
 * headline, and the type and number move to the small line above it.
 */

/** `EXECUTIVE ORDER` -> `Executive order`. */
function sentenceCase(label: string): string {
  const lower = label.trim().toLowerCase();
  return lower ? `${lower[0]!.toUpperCase()}${lower.slice(1)}` : '';
}

/**
 * The kicker for a policy card, read from its badges (`EXECUTIVE ORDER`,
 * `EO 14433`), and the badges left for the footer once the kicker has said
 * those two.
 */
export function policyKicker(badges: readonly string[] | undefined): { kicker: string | null; rest: string[] } {
  const all = badges ?? [];
  const number = all.map((b) => b.match(/^EO (\d+)$/)?.[1]).find(Boolean) ?? null;
  const kind = all.find((b) => !/^EO \d+$/.test(b)) ?? null;
  if (!kind && !number) return { kicker: null, rest: [...all] };
  const kicker = [kind ? sentenceCase(kind) : 'Executive order', number].filter(Boolean).join(' ');
  return { kicker, rest: all.filter((b) => b !== kind && !/^EO \d+$/.test(b)) };
}
