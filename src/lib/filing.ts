import type { Signal } from '@/providers/types';

/**
 * Small readings of a signal that the member page and the filing view share.
 *
 * Only `import type`, so it is unit-tested with no React and no network.
 */

const DAY = 86_400_000;

/** The STOCK Act's limit, in days, between a member's trade and its disclosure. */
export const DISCLOSURE_LIMIT_DAYS = 45;

/** Do not mistake a transaction-date sorting fallback for a disclosure date. */
export function disclosureAt(signal: Signal): number | null {
  const explicit = signal.trade?.disclosedAt;
  if (explicit !== undefined) return explicit !== null && Number.isFinite(explicit) ? explicit : null;
  // Older cached Congress trades only said "Disclosed N days later" when
  // the provider knew both dates — "later." on time, "later — past the …
  // deadline." when late. Otherwise their timestamp is ambiguous.
  if (signal.source === 'congress' && signal.trade && !/Disclosed \d+ days? later\b/.test(signal.text)) return null;
  return Number.isFinite(signal.timestamp) ? signal.timestamp : null;
}

/** Days from the trade to its disclosure, when the source gave both dates. */
export function disclosureLag(signal: Signal): number | null {
  const traded = signal.trade?.tradedAt;
  const disclosed = disclosureAt(signal);
  if (traded == null || !Number.isFinite(traded) || disclosed === null) return null;
  return Math.max(0, Math.round((disclosed - traded) / DAY));
}

/** Filed past the deadline — by the provider's badge, or by the dates. */
export function isLate(signal: Signal): boolean {
  if (signal.badges?.includes('LATE FILING')) return true;
  const lag = disclosureLag(signal);
  return signal.source === 'congress' && lag !== null && lag > DISCLOSURE_LIMIT_DAYS;
}

export type PartyTag = 'DEM' | 'REP' | 'IND';

/**
 * The party as a three-letter tag, read from a subtitle like `CA-11 · Democrat`.
 *
 * Shown as a neutral outlined tag — never a party colour, which in this app
 * would read as direction.
 */
export function partyTag(subtitle?: string | null): PartyTag | null {
  if (!subtitle) return null;
  // A whole `·`-separated part, so a sentence like "Trades filed by
  // Republican members" — a party's own subtitle — is not read as a member's.
  for (const part of subtitle.split('·').map((p) => p.trim().toLowerCase())) {
    if (part === 'democrat') return 'DEM';
    if (part === 'republican') return 'REP';
    if (part === 'independent') return 'IND';
  }
  return null;
}

/** `CA-11 · Democrat` without the party, which the tag beside it already says. */
export function withoutParty(subtitle?: string | null): string {
  if (!subtitle) return '';
  return subtitle
    .split('·')
    .map((part) => part.trim())
    .filter((part) => part && !/^(Democrat|Republican|Independent)$/i.test(part))
    .join(' · ');
}

/** `2026-07-24` — the form filings print dates in, read as written. */
export function isoDate(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

/** The company or asset, when the trade names more than its ticker. */
export function assetName(signal: Signal): string | null {
  const name = signal.trade?.assetName;
  if (name && name.toUpperCase() !== (signal.ticker ?? '').toUpperCase()) return name;
  // Congress trades carry the company in the sentence: "bought BE · Bloom Energy (…".
  const m = signal.text.match(/ · ([^(.]+?)(?: \(|\.| on )/);
  return m?.[1]?.trim() ?? null;
}

/**
 * The company a trade was in, as filed. Older cached trades held only the
 * ticker in `assetName`, so those fall back to reading it from the sentence.
 */
export function companyOf(signal: Signal): string | null {
  const filed = signal.trade?.assetName?.trim();
  const ticker = signal.ticker?.toUpperCase();
  return filed && filed.toUpperCase() !== ticker ? filed : assetName(signal);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * `22 Sep 2026`, read in UTC like `isoDate`: filings carry a calendar day,
 * not a moment, so the reader's time zone must not move it.
 */
export function dayDate(at: number): string {
  const d = new Date(at);
  // Non-breaking spaces, so the date never splits across lines.
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/**
 * `22 Sep`, or `22 Sep 2025` outside the current year: `dayDate` for a row
 * too tight to carry a year that goes without saying. UTC, like `dayDate`.
 */
export function rowDate(at: number, now: number = Date.now()): string {
  const d = new Date(at);
  const sameYear = d.getUTCFullYear() === new Date(now).getUTCFullYear();
  // Non-breaking, like `dayDate`.
  return sameYear ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` : dayDate(at);
}

const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** `22 September 2026`, for a screen reader, which reads "Sep" as a word. */
export function spokenDate(at: number): string {
  const d = new Date(at);
  return `${d.getUTCDate()} ${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Whose account a congressional trade was in, when it was not the member's own. */
export function accountLabel(signal: Signal): string | null {
  // The sentence says it the one way the report codes it: "in a spouse’s account".
  const m = signal.text.match(/ in a (spouse’s|joint|dependent child’s|related) account/);
  if (!m) return null;
  const who = m[1]!;
  return `${who[0]!.toUpperCase()}${who.slice(1)} account`;
}
