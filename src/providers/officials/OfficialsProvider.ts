import { curatedGroup, groupMatches, groupPart, TRUMP_GROUP, TRUMP_OFFICIALS } from '@/groups/curated';
import { getJson, isAbort } from '@/lib/http';
import { newestPage } from '@/providers/page';
import type {
  Actor,
  GetSignalsOptions,
  Provider,
  ProviderMode,
  Signal,
  SubjectResult,
} from '@/providers/types';
import {
  OGE_API,
  displayName,
  nameMatches,
  normalizeFiling,
  officialHandle,
  parseRow,
  portraitUrl,
  postLine,
  queryTerm,
  searchTermsFor,
  type OgeFiling,
  type OgeRawRow,
} from './oge';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ✅  WORKS WITH NO KEY
 * ═══════════════════════════════════════════════════════════════════════════
 * Executive-branch financial disclosures from the Office of Government Ethics:
 * the President's and Vice President's, and every Senate-confirmed
 * appointee's — periodic transaction reports (OGE 278-T), annual reports,
 * nominee reports, ethics agreements. Read from the REST endpoint behind OGE's
 * own search page (see `oge.ts`).
 *
 * A card is one filed document with a link to its PDF. The trades inside are
 * not read: many of the President's reports are scans, and a wrong ticker on
 * the President's card is worse than none.
 *
 * The endpoint sends no CORS headers, so like the SEC sources this works in
 * the native app and not in a web browser.
 * ═══════════════════════════════════════════════════════════════════════════
 */

/** Rows asked for per request. */
const PAGE = 300;
/**
 * Rows read per search word before giving up. A common surname ("Johnson")
 * matches several hundred, and OGE's order is its own, so stopping at the
 * first page could drop an official's newest filings without a word.
 */
const MAX_ROWS = 1500;
/** OGE adds documents in a nightly batch; half an hour is plenty fresh. */
const CACHE_TTL_MS = 30 * 60 * 1000;
/** Search words remembered at once. Typeahead adds one per settled keystroke. */
const CACHE_ENTRIES = 40;
/** Searches in flight at once when a whole group refreshes. */
const CONCURRENCY = 4;

const cache = new Map<string, { rows: OgeFiling[]; fetchedAt: number }>();

interface OgeResponse {
  recordsFiltered?: number;
  data?: OgeRawRow[];
}

/** Keep the newest entries only: expired ones go first, then the oldest. */
function remember(key: string, rows: OgeFiling[]): void {
  const now = Date.now();
  for (const [k, v] of cache) if (now - v.fetchedAt >= CACHE_TTL_MS) cache.delete(k);
  cache.delete(key);
  cache.set(key, { rows, fetchedAt: now });
  // A Map iterates in insertion order, so the first key is the oldest.
  while (cache.size > CACHE_ENTRIES) cache.delete(cache.keys().next().value!);
}

/** Every row matching one search word, parsed, cached by the word. */
async function searchRows(term: string, signal?: AbortSignal): Promise<OgeFiling[]> {
  const key = term.trim().toLowerCase();
  const cached = cache.get(key);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.rows;

  const raw: OgeRawRow[] = [];
  let total = Infinity;
  while (raw.length < Math.min(total, MAX_ROWS)) {
    const url =
      `${OGE_API}?draw=1&start=${raw.length}&length=${PAGE}` +
      `&search%5Bvalue%5D=${encodeURIComponent(key)}`;
    const res = await getJson<OgeResponse>(url, { signal, timeoutMs: 20_000 });
    const page = res.data ?? [];
    raw.push(...page);
    total = res.recordsFiltered ?? raw.length;
    if (page.length === 0) break;
  }
  if (total > raw.length) {
    console.warn(`[officials] "${key}" matches ${total} OGE rows; read the first ${raw.length}`);
  }

  const rows = raw.map(parseRow).filter((r): r is OgeFiling => r !== null);
  remember(key, rows);
  return rows;
}

/**
 * One official's filings, by handle: from the narrowest search that finds any
 * (see `searchTermsFor`), so a common surname never hits the row cap first.
 */
async function filingsFor(handle: string, signal?: AbortSignal): Promise<OgeFiling[]> {
  for (const term of searchTermsFor(handle)) {
    const rows = await searchRows(term, signal);
    const mine = rows.filter((r) => officialHandle(r.name) === handle);
    if (mine.length > 0) return mine;
  }
  return [];
}

/** `fn` over `items`, a few at a time, so a group refresh does not open twenty sockets. */
async function mapLimited<T, R>(items: readonly T[], fn: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try {
        out[i] = { status: 'fulfilled', value: await fn(items[i]!) };
      } catch (reason) {
        out[i] = { status: 'rejected', reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
  return out;
}

/** Portraits of the officials the app knows, by handle. Anyone else has none. */
const PORTRAITS = new Map(TRUMP_OFFICIALS.map((o) => [officialHandle(o.name), portraitUrl(o.portrait)]));

function portraitFor(handle: string): string | null {
  return PORTRAITS.get(handle) ?? null;
}

function actorFor(handle: string, f: OgeFiling): Actor {
  return {
    handle,
    displayName: displayName(f.name),
    subtitle: postLine(f),
    avatarUrl: portraitFor(handle),
  };
}

const circleRows = (): SubjectResult[] =>
  TRUMP_OFFICIALS.map((o) => ({
    source: 'officials' as const,
    handle: officialHandle(o.name),
    displayName: displayName(o.name),
    subtitle: o.role,
    avatarUrl: portraitUrl(o.portrait),
  }));

export const OfficialsProvider: Provider<OgeFiling> = {
  id: 'officials',
  label: 'Officials',
  sigil: '',
  color: '#2DD4BF',
  icon: 'fa6:building-flag',
  blurb: 'Financial disclosures by the President, his cabinet and other appointees',
  subjectNoun: 'an official',
  provenance: 'U.S. Office of Government Ethics, no key required',

  // Derived rather than stored, so an official followed before portraits
  // existed, and their cached cards, pick the photo up too.
  subjectAvatarUrl(handle: string): string | null {
    return portraitFor(handle);
  },

  mode(): ProviderMode {
    return 'public';
  },

  async searchSubjects(query: string, signal?: AbortSignal): Promise<SubjectResult[]> {
    const term = query.trim();
    const groups = groupMatches(TRUMP_GROUP, term) ? [groupPart(TRUMP_GROUP, 'officials')] : [];

    // Nothing typed: the group, then the President and his cabinet, so the
    // screen opens on something to follow. No network, like the parties.
    if (!term) return [...groups, ...circleRows()];
    if (term.length < 2) return groups;

    const word = queryTerm(term);
    if (word.length < 2) return groups;
    const rows = await searchRows(word, signal);

    // One row per person, carrying their newest post.
    const people = new Map<string, OgeFiling & { count: number }>();
    for (const r of rows) {
      if (!nameMatches(r.name, term)) continue;
      const handle = officialHandle(r.name);
      const seen = people.get(handle);
      if (!seen) people.set(handle, { ...r, count: 1 });
      else {
        seen.count += 1;
        if (r.addedAt > seen.addedAt) Object.assign(seen, { ...r, count: seen.count });
      }
    }

    const found = [...people.values()]
      .sort((a, b) => b.addedAt - a.addedAt)
      .slice(0, 12)
      .map((p) => ({
        source: 'officials' as const,
        handle: officialHandle(p.name),
        displayName: displayName(p.name),
        subtitle: [postLine(p), `${p.count} filing${p.count === 1 ? '' : 's'}`].filter(Boolean).join(' · '),
        avatarUrl: portraitFor(officialHandle(p.name)),
      }));

    return [...groups, ...found];
  },

  async groupMembers(handle: string): Promise<SubjectResult[] | null> {
    return curatedGroup('officials', handle) ? circleRows() : null;
  },

  async getSignals(handle: string, options: GetSignalsOptions = {}): Promise<Signal[]> {
    const members = curatedGroup('officials', handle)
      ? TRUMP_OFFICIALS.map((o) => officialHandle(o.name))
      : [handle];

    const results = await mapLimited(members, (m) => filingsFor(m, options.signal));

    const signals: Signal[] = [];
    let failures = 0;
    let lastError: unknown = null;
    for (const r of results) {
      if (r.status === 'rejected') {
        if (isAbort(r.reason)) throw r.reason;
        failures += 1;
        lastError = r.reason;
        continue;
      }
      for (const f of r.value) {
        const s = normalizeFiling(f, actorFor(handle, f));
        if (s) signals.push(s);
      }
    }
    // One official's search failing must not cost the group the rest; all of
    // them failing is an outage, and the feed should say so.
    if (failures === members.length && lastError) throw lastError;

    return newestPage(signals, options);
  },

  normalizeSignal(raw: OgeFiling, actor: Actor): Signal {
    const signal = normalizeFiling(raw, actor);
    if (!signal) throw new Error(`Not a filing worth a card: ${raw.label}`);
    return signal;
  },
};
