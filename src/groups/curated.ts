/**
 * Hand-picked groups that cut across sources — the "Other groups" in the
 * Follow flow and on the watchlist.
 *
 * A party is one source's idea (Congress knows who is a Republican). A group
 * like "Trump circle" is not: the President files with the Office of
 * Government Ethics, his family's companies file Form 4s with the SEC, and his
 * allies in Congress file under the STOCK Act. So a curated group is one
 * subject per source, all sharing the same `group:<id>` handle, and the
 * screens put those parts back together into one row.
 *
 * Free of network and framework imports so the lists can be unit-tested, and
 * imported with relative `.ts` paths for the same reason.
 *
 * Membership here is a judgement call written down, not something derived
 * from data, so each list says what put a name on it.
 */

import type { SourceId } from '../providers/types.ts';

export interface CuratedGroup {
  /** The part after `group:` in every source's handle. */
  id: string;
  /** One name for the whole group, whichever source it is seen from. */
  label: string;
  /** What the group is, in one line, for the watchlist row. */
  blurb: string;
  /** Sources the group has a part in, in the order the screens list them. */
  sources: readonly SourceId[];
  /** What this group means within each of its sources: the Follow row's subtitle. */
  partSubtitle: Partial<Record<SourceId, string>>;
}

export const TRUMP_GROUP: CuratedGroup = {
  id: 'trump',
  label: 'Trump circle',
  blurb: 'Donald Trump, his cabinet, his family’s companies and his closest allies in Congress',
  sources: ['officials', 'insider', 'congress'],
  partSubtitle: {
    officials: 'The President and his cabinet’s OGE disclosures',
    insider: 'Form 4s at the companies the Trump family runs or sits on',
    congress: 'Trades by his closest allies in the House and Senate',
  },
};

export const CURATED_GROUPS: readonly CuratedGroup[] = [TRUMP_GROUP];

const PREFIX = 'group:';

export function groupHandle(group: CuratedGroup): string {
  return `${PREFIX}${group.id}`;
}

/** The curated group a handle stands for in `source`, or null. Case-insensitive. */
export function curatedGroup(source: SourceId, handle: string): CuratedGroup | null {
  const value = handle.trim().toLowerCase();
  if (!value.startsWith(PREFIX)) return null;
  const id = value.slice(PREFIX.length);
  const group = CURATED_GROUPS.find((g) => g.id === id);
  return group && group.sources.includes(source) ? group : null;
}

/** The Follow-flow row for one source's part of a group. */
export function groupPart(group: CuratedGroup, source: SourceId) {
  return {
    source,
    handle: groupHandle(group),
    displayName: group.label,
    subtitle: group.partSubtitle[source] ?? group.blurb,
    avatarUrl: null,
  };
}

/**
 * The subjects an action on one subject reaches: every part of a curated
 * group, which is followed, muted and unfollowed as one from whichever screen;
 * otherwise just the subject itself.
 */
export function reachOf(source: SourceId, handle: string): { source: SourceId; handle: string }[] {
  const group = curatedGroup(source, handle);
  return group ? group.sources.map((src) => ({ source: src, handle: groupHandle(group) })) : [{ source, handle }];
}

/** Results to follow, with a curated group's part expanded into all of its parts. */
export function withGroupParts<T extends { source: SourceId; handle: string }>(
  results: readonly T[],
): (T | ReturnType<typeof groupPart>)[] {
  return results.flatMap((r): (T | ReturnType<typeof groupPart>)[] => {
    const group = curatedGroup(r.source, r.handle);
    return group ? group.sources.map((src) => groupPart(group, src)) : [r];
  });
}

/** Shortest typed query that can surface a group, so "CI" or "R" stays a ticker search. */
const MIN_GROUP_QUERY = 3;

/**
 * True when `term` should surface the group in a source's search: nothing
 * typed, or every typed word begins a word of the group's name or its id.
 */
export function groupMatches(group: CuratedGroup, term: string): boolean {
  const t = term.trim().toLowerCase();
  if (!t) return true;
  if (t.length < MIN_GROUP_QUERY) return false;
  const words = [...group.label.toLowerCase().split(/[^a-z0-9]+/), group.id].filter(Boolean);
  const typed = t.split(/[^a-z0-9]+/).filter(Boolean);
  return typed.length > 0 && typed.every((w) => words.some((n) => n.startsWith(w)));
}

// ───────────────────────────────────────────────────────────────────────────
// Trump circle, part by part
// ───────────────────────────────────────────────────────────────────────────

/**
 * Executive-branch filers, by the name exactly as OGE files it (`Last, First
 * Middle`), which is what its search matches and what each row carries back.
 *
 * The President and the Senate-confirmed heads of the departments and
 * cabinet-level offices he appointed. Checked against OGE's own records in
 * October 2026: every name here has filings on file.
 *
 * `portrait` is the official's government portrait on Wikimedia Commons, as
 * the `a/ab/File_name.jpg` path Commons stores it under (the two folders are
 * from the MD5 of the file name). Every one is a U.S. government work and
 * marked public domain on Commons, checked December 2026. The provider turns
 * it into an image address (`portraitUrl` in `@/providers/officials/oge`).
 */
export const TRUMP_OFFICIALS: readonly { name: string; role: string; portrait: string }[] = [
  { name: 'Trump, Donald J', role: 'President', portrait: '1/16/Official_Presidential_Portrait_of_President_Donald_J._Trump_(2025).jpg' },
  { name: 'Vance, JD', role: 'Vice President', portrait: '4/46/March_2026_Official_Vice_Presidential_Portrait_of_JD_Vance_(medium_crop)_(2).jpg' },
  { name: 'Bessent, Scott', role: 'Treasury Secretary', portrait: 'd/d6/Official_portrait_of_Treasury_Secretary_Scott_Bessent_(borderless)_(cropped).jpg' },
  { name: 'Lutnick, Howard', role: 'Commerce Secretary', portrait: '2/29/Howard_Lutnick_2025_(cropped1).jpg' },
  { name: 'Rubio, Marco', role: 'Secretary of State', portrait: 'f/f7/Official_portrait_of_Secretary_Marco_Rubio_(cropped)(2).jpg' },
  { name: 'Hegseth, Pete', role: 'Defense Secretary', portrait: '2/2f/Pete_Hegseth_Official_Portrait.jpg' },
  { name: 'Bondi, Pam', role: 'Attorney General', portrait: 'e/e0/Pam_Bondi_official_portrait_(cropped)(2).jpg' },
  { name: 'Burgum, Douglas J', role: 'Interior Secretary', portrait: '4/4b/Doug_Burgum_2025_DOI_portrait_(cropped)(b).jpg' },
  { name: 'Wright, Christopher A', role: 'Energy Secretary', portrait: 'd/da/Secretary_Chris_Wright_Official_Portrait_(cropped).jpg' },
  { name: 'Kennedy, Robert F', role: 'Health and Human Services Secretary', portrait: 'd/d8/Robert_F._Kennedy_Jr.,_official_portrait_(2025)_(cropped_3-4)_(b).jpg' },
  { name: 'McMahon, Linda E', role: 'Education Secretary', portrait: 'b/b9/ED_Sec_Linda_McMahon_(cropped).jpg' },
  { name: 'Duffy, Sean', role: 'Transportation Secretary', portrait: '6/60/Secretary_of_Transportation_Sean_Duffy_Official_Portrait.jpg' },
  { name: 'Noem, Kristi', role: 'Homeland Security Secretary', portrait: '2/2a/Official_Portrait_of_Secretary_Kristi_Noem.jpg' },
  { name: 'Rollins, Brooke L', role: 'Agriculture Secretary', portrait: 'a/a1/Second_Portrait_of_Secretary_Rollins.jpg' },
  { name: 'Zeldin, Lee', role: 'EPA Administrator', portrait: 'd/da/Lee-Zeldin-EPA-Official-Portrait.jpg' },
  { name: 'Loeffler, Kelly', role: 'SBA Administrator', portrait: 'b/bf/Kelly_Loeffler,_official_portrait_(2025).jpg' },
  { name: 'Vought, Russell', role: 'OMB Director', portrait: '0/06/Russell_Vought,_official_portrait_(2025)_(cropped1).jpg' },
  { name: 'Greer, Jamieson', role: 'Trade Representative', portrait: 'b/bb/Official_portrait_of_U.S._Trade_Representative_Jamieson_Greer_(cropped_2).jpg' },
  { name: 'Gabbard, Tulsi', role: 'Director of National Intelligence', portrait: '7/7a/Director_Tulsi_Gabbard_Official_Portrait.jpg' },
  { name: 'Ratcliffe, John L', role: 'CIA Director', portrait: 'c/c0/John_Ratcliffe_official_photo.jpg' },
  { name: 'Patel, Kashyap', role: 'FBI Director', portrait: '9/9f/Official_Portrait_of_FBI_Director_Kash_Patel_(cropped).jpg' },
];

/**
 * Public companies where a Trump is an officer, director, founder or major
 * holder, as EDGAR spells their tickers. Listed as the group's members; the
 * feed follows the people below rather than these companies' whole filing
 * streams.
 *
 * `everyone`: Trump Media is the family's own company, so every insider there
 * counts and its own Form 4 stream is followed. At the others the Trumps hold
 * one seat among many — a stranger's option exercise at PSQ is not news about
 * this group — so their filings arrive through the family's own filer IDs.
 */
export const TRUMP_COMPANIES: readonly { ticker: string; name: string; why: string; everyone: boolean }[] = [
  { ticker: 'DJT', name: 'Trump Media & Technology Group', why: 'majority-owned by the President’s trust', everyone: true },
  { ticker: 'ABTC', name: 'American Bitcoin', why: 'co-founded by Eric Trump', everyone: false },
  { ticker: 'PSQH', name: 'PSQ Holdings', why: 'Donald Trump Jr. on the board', everyone: false },
  { ticker: 'PEW', name: 'GrabAGun', why: 'Donald Trump Jr. on the board', everyone: false },
  { ticker: 'DOMH', name: 'Dominari Holdings', why: 'Donald Jr. and Eric Trump advisers and holders', everyone: false },
  { ticker: 'UMAC', name: 'Unusual Machines', why: 'Donald Trump Jr. an adviser and holder', everyone: false },
];

/**
 * The family as SEC reporting owners. A reporting owner's own submissions list
 * every Form 4 they file, at any company, so following the person catches a
 * PSQ filing that a company's busy filing stream would push out of view.
 * Checked against EDGAR in October 2026.
 */
export const TRUMP_FILERS: readonly { cik: string; name: string }[] = [
  { cik: '0000947033', name: 'Donald J. Trump' },
  { cik: '0002016181', name: 'Donald Trump Jr.' },
  { cik: '0002057754', name: 'Eric Trump' },
];

/**
 * Members of Congress, by bioguide ID so a shared surname can never pull in
 * the wrong person: the House Republican leadership, members who served on
 * his White House staff, and the members most consistently at his side.
 * Senators only show where a keyed aggregator is set; the keyless House index
 * has no Senate.
 *
 * Only members who file trade reports appear in the group's feed — in October
 * 2026 that was Donalds, McClain, Gill and Jordan. A member who has left
 * Congress drops out of the roster and so out of the group (Marjorie Taylor
 * Greene, the most active trader among his allies, resigned in January 2026).
 */
export const TRUMP_ALLIES: ReadonlySet<string> = new Set([
  'J000299', // Mike Johnson, Speaker (LA-4)
  'S001176', // Steve Scalise, Majority Leader (LA-1)
  'E000294', // Tom Emmer, Majority Whip (MN-6)
  'M001136', // Lisa McClain, Republican Conference Chair (MI-9)
  'J000311', // Brian Jack, his former White House political director (GA-3)
  'G000603', // Brandon Gill (TX-26)
  'S001196', // Elise Stefanik (NY-21)
  'J000289', // Jim Jordan (OH-4)
  'D000032', // Byron Donalds (FL-19)
  'J000304', // Ronny Jackson, his former White House physician (TX-13)
  'L000596', // Anna Paulina Luna (FL-13)
  'B000825', // Lauren Boebert (CO-4)
  'T000278', // Sen. Tommy Tuberville (AL)
  'M001242', // Sen. Bernie Moreno (OH)
  'B001299', // Sen. Jim Banks (IN)
]);
