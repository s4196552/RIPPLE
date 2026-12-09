/**
 * Reading the Office of Government Ethics' public disclosure index.
 *
 * OGE publishes the financial disclosures of the President, the Vice President
 * and every Senate-confirmed appointee through a Domino REST endpoint — the
 * one its own "Officials' Individual Disclosures" search page calls. No key,
 * no signup. Each row is one filed document: who, their post, when it was
 * added, and a link to the PDF.
 *
 * The transactions themselves live only inside those PDFs (and the
 * President's are often scans), so a card here says "a periodic transaction
 * report was filed" and links the document, exactly as an unread House filing
 * does. Nothing is guessed out of the PDF.
 *
 * Free of network and framework imports so it can be unit-tested directly.
 */

import type { Actor, Signal } from '../types.ts';

export const OGE_API = 'https://extapps2.oge.gov/201/Presiden.nsf/API.xsp/v3/rest';

/**
 * A 250px-wide thumbnail of an official's portrait on Wikimedia Commons, from
 * its `a/ab/File_name.jpg` path (see `TRUMP_OFFICIALS`). 250 is one of the
 * widths Commons keeps ready, so the image comes from its cache rather than
 * being drawn on request.
 */
export function portraitUrl(path: string): string {
  const file = path.slice(path.lastIndexOf('/') + 1);
  return encodeURI(`https://upload.wikimedia.org/wikipedia/commons/thumb/${path}/250px-${file}`);
}

/** One row as the endpoint returns it. `type` is HTML: a label and, usually, a link. */
export interface OgeRawRow {
  type?: string;
  name?: string;
  agency?: string;
  title?: string;
  level?: string;
  /** `2025-08-19T16:06:52`, no zone. */
  docDate?: string;
  /** The amended report's own date when this row amends one, else empty. */
  amended?: string;
}

export interface OgeFiling {
  /** As OGE files it: `Trump, Donald J`. */
  name: string;
  /** Their post: `President`, `Secretary`. */
  title: string;
  agency: string;
  /** The document's type, stripped of markup: `278 Transaction`, `Annual (2026)`. */
  label: string;
  /** The PDF. Null for older documents OGE only releases on request. */
  url: string | null;
  /** When OGE added it, epoch ms. */
  addedAt: number;
  amended: boolean;
}

/** `Trump, Donald J` -> `trump_donald-j`: the comma kept as `_` so the surname can be read back. */
export function officialHandle(name: string): string {
  const [last = '', first = ''] = name.split(/,\s*/, 2);
  const part = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  const l = part(last);
  const f = part(first);
  return f ? `${l}_${f}` : l;
}

/**
 * What to type into OGE's search to find this handle's rows: the longest word
 * of the surname. The search matches substrings of any column, so one
 * distinctive word finds the person; the rows are then narrowed to exactly
 * this handle.
 */
export function searchTermFor(handle: string): string {
  const surname = handle.split('_')[0] ?? handle;
  return surname
    .split('-')
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)[0] ?? surname;
}

/**
 * The searches that find this handle's rows, narrowest first.
 *
 * OGE matches the typed text as a substring, so `kennedy, robert` finds only
 * `Kennedy, Robert F`, where `kennedy` alone also finds every other Kennedy
 * and any agency named for one. The narrow search keeps a common surname from
 * running past the row cap and losing the official's newest filings. The
 * surname alone comes second, for a name OGE writes differently (`Trump,Donald`
 * with no space, a suffix with a full stop) that the phrase would miss.
 *
 * The surname's last word sits against the comma, so the phrase also matches
 * a compound surname written with a space or a hyphen.
 */
export function searchTermsFor(handle: string): string[] {
  const [surname = handle, given = ''] = handle.split('_', 2);
  const last = surname.split('-').filter(Boolean).pop();
  const first = given.split('-').filter(Boolean)[0];
  const broad = searchTermFor(handle);
  return last && first ? [`${last}, ${first}`, broad] : [broad];
}

/**
 * Whether a typed query names this filer: every word typed must begin a word
 * of their name, in any order. "Donald Trump" finds `Trump, Donald J`, and so
 * does "trump d" — a whole-phrase match would miss the first because of the
 * middle initial in between.
 */
export function nameMatches(name: string, query: string): boolean {
  const words = name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const typed = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return typed.length > 0 && typed.every((t) => words.some((w) => w.startsWith(t)));
}

/** The word to send OGE's search for a typed query: its longest, the most selective. */
export function queryTerm(query: string): string {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)[0] ?? '';
}

/**
 * `2025-08-19T16:06:52`, which OGE stamps in Washington time with no zone, as
 * epoch ms. Read as UTC it would land four or five hours early — and OGE's
 * nightly batch posts around 4am Eastern, so every filing would show on the
 * previous day west of New York.
 *
 * US Eastern daylight time runs from 2am on the second Sunday in March to 2am
 * on the first Sunday in November (the rule since 2007).
 */
export function easternToEpoch(local: string): number {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return NaN;
  const [y, mo, d, h, mi, sec] = m.slice(1).map(Number) as [number, number, number, number, number, number];
  const asUtc = Date.UTC(y, mo - 1, d, h, mi, sec);
  const nthSunday = (month: number, n: number) => {
    const first = new Date(Date.UTC(y, month, 1)).getUTCDay();
    return 1 + ((7 - first) % 7) + (n - 1) * 7;
  };
  const dstStart = Date.UTC(y, 2, nthSunday(2, 2), 2);
  const dstEnd = Date.UTC(y, 10, nthSunday(10, 1), 2);
  const offsetHours = asUtc >= dstStart && asUtc < dstEnd ? 4 : 5;
  return asUtc + offsetHours * 3600_000;
}

/** `Trump, Donald J` -> `Donald J. Trump`; `Vance, JD` -> `JD Vance`. */
export function displayName(name: string): string {
  const [last = '', first = ''] = name.split(/,\s*/, 2);
  // A lone capital is a middle initial, which reads better with its full stop.
  const given = first
    .trim()
    .split(/\s+/)
    .map((w) => (/^[A-Z]$/.test(w) ? `${w}.` : w))
    .join(' ');
  return [given, last.trim()].filter(Boolean).join(' ') || name;
}

function decode(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/**
 * OGE writes some file names with raw spaces and others already escaped
 * (`278T(2)%20AMENDED.pdf`), so decode first and escape once.
 */
function fileUrl(href: string): string {
  try {
    return encodeURI(decodeURI(href));
  } catch {
    return encodeURI(href);
  }
}

/**
 * Parse one row. Null when it has no name or no date.
 *
 * `type` comes in two shapes: `<a href='…pdf'>Annual (2026)</a>` for a
 * document that is online, and `278 Transaction (<a href='…201 Request…'>Request
 * this Document</a>)` for one released only on request. Only a link into the
 * index's `$FILE` store is a document; the request form is not.
 */
export function parseRow(raw: OgeRawRow): OgeFiling | null {
  const name = raw.name?.trim();
  const addedAt = raw.docDate ? easternToEpoch(raw.docDate) : NaN;
  if (!name || !Number.isFinite(addedAt)) return null;

  const type = raw.type ?? '';
  const href = type.match(/href='([^']+)'/)?.[1] ?? null;
  const url = href && href.includes('/$FILE/') ? fileUrl(href) : null;
  const label = decode(type)
    .replace(/\(\s*Request this Document\s*\)/i, '')
    .replace(/\(\s*Amended[^)]*\)/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    name,
    title: decode(raw.title ?? '').trim(),
    agency: decode(raw.agency ?? '').trim(),
    label: label || 'Disclosure',
    url,
    addedAt,
    amended: !!raw.amended?.trim(),
  };
}

/** The kinds of document worth a card, and how a card says each. */
function describeKind(label: string): { phrase: string; badge: string } | null {
  if (/^278 Transaction/i.test(label)) return { phrase: 'a periodic transaction report', badge: '278-T' };
  const annual = label.match(/^Annual(?: Term)?\s*\((\d{4})\)/i);
  if (annual) return { phrase: `an annual financial disclosure for ${annual[1]}`, badge: 'ANNUAL' };
  if (/^Annual/i.test(label)) return { phrase: 'an annual financial disclosure', badge: 'ANNUAL' };
  if (/^Nominee 278/i.test(label)) return { phrase: 'a nominee financial disclosure', badge: 'NOMINEE' };
  if (/^New Entrant/i.test(label)) return { phrase: 'a new-entrant financial disclosure', badge: 'NEW ENTRANT' };
  if (/^Termination/i.test(label)) return { phrase: 'a termination report', badge: 'TERMINATION' };
  if (/^Certificate of Divestiture/i.test(label)) return { phrase: 'a certificate of divestiture', badge: 'DIVESTITURE' };
  if (/^Certification of Ethics Agreement/i.test(label)) {
    return { phrase: 'certification that their ethics agreement is met', badge: 'ETHICS AGREEMENT' };
  }
  if (/^Ethics Agreement/i.test(label)) return { phrase: 'an ethics agreement', badge: 'ETHICS AGREEMENT' };
  if (/Waiver/i.test(label)) return { phrase: 'a conflict-of-interest waiver', badge: 'WAIVER' };
  // Candidate reports belong to a campaign, not to the office being watched.
  return null;
}

/** Stable across refreshes: the PDF's address, which OGE never reuses. */
export function filingId(f: OgeFiling): string {
  return `officials:${f.url ?? `${officialHandle(f.name)}:${f.addedAt}:${f.label}`}`;
}

/**
 * One filing as a card, or null for a row that is not worth one — a document
 * that is not online, or a campaign's candidate report.
 */
export function normalizeFiling(f: OgeFiling, actor: Actor): Signal | null {
  if (!f.url) return null;
  const kind = describeKind(f.label);
  if (!kind) return null;

  const who = displayName(f.name);
  const post = postPhrase(f);
  return {
    id: filingId(f),
    source: 'officials',
    actor,
    text:
      `${who}${post ? ` (${post})` : ''} filed ${kind.phrase}` +
      (kind.badge === '278-T' ? '. The trades are listed in the PDF.' : '.'),
    url: f.url,
    timestamp: f.addedAt,
    badges: f.amended ? [kind.badge, 'AMENDED'] : [kind.badge],
  };
}

/**
 * The post the filing was made in, as OGE recorded it then: `Director, Central
 * Intelligence Agency`. Taken from the filing rather than from who the person
 * is now, because an official's older reports were filed in other posts.
 */
export function postPhrase(f: Pick<OgeFiling, 'title' | 'agency'>): string | null {
  const agency = f.agency.replace(/ Of The /g, ' of the ').replace(/ of The /g, ' of the ');
  if (!f.title) return agency || null;
  // "President, White House Office" says no more than "President".
  if (!agency || /^White House Office$/i.test(agency)) return f.title;
  return `${f.title}, ${agency}`;
}

/** The post as a subtitle: `President · White House Office`. */
export function postLine(f: Pick<OgeFiling, 'title' | 'agency'>): string | null {
  return [f.title, f.agency].filter(Boolean).join(' · ') || null;
}
