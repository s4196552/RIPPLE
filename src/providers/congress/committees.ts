/**
 * Committee seats: which committees and subcommittees a member sits on, and
 * in what role.
 *
 * The data is two files from the same `unitedstates/congress-legislators`
 * project the roster comes from: `committees-current.json` (names, chambers,
 * subcommittees) and `committee-membership-current.json` (who sits where,
 * keyed by committee code). Subcommittee codes are the parent's code plus the
 * subcommittee's own id, e.g. `HSBA` + `16` = `HSBA16` (Capital Markets).
 *
 * Free of network and framework imports so it can be unit-tested directly.
 */

import type { CommitteeSeat } from '../types.ts';

export interface RawCommittee {
  type?: string;
  name?: string;
  thomas_id?: string;
  subcommittees?: { name?: string; thomas_id?: string }[];
}

export interface RawCommitteeMember {
  bioguide?: string;
  title?: string;
  rank?: number;
}

export type RawMembership = Record<string, RawCommitteeMember[]>;

/**
 * `House Committee on Financial Services` -> `Financial Services`.
 * `Senate Select Committee on Intelligence` -> `Intelligence`.
 * Names that do not follow the pattern (`Joint Economic Committee`) are kept.
 */
export function shortCommitteeName(name: string): string {
  const short = name
    .replace(/^(House|Senate|Joint)\s+(Permanent\s+)?(Select\s+|Special\s+)?Committee\s+(of\s+Congress\s+)?on\s+(the\s+)?/i, '')
    .trim();
  return short.length > 0 ? short : name;
}

/**
 * The roster spells leadership roles six ways (`Chairman`, `Chairwoman`,
 * `Chair`, ...). One word per role keeps the screen consistent.
 */
export function normalizeTitle(title: string | undefined): string | null {
  if (!title) return null;
  const t = title.trim().toLowerCase();
  if (t === 'chair' || t === 'chairman' || t === 'chairwoman') return 'Chair';
  if (t.startsWith('vice chair')) return 'Vice Chair';
  if (t === 'cochairman' || t === 'co-chair' || t === 'cochair') return 'Co-chair';
  if (t === 'ranking member') return 'Ranking Member';
  if (t === 'ex officio') return 'Ex officio';
  return title.trim();
}

const CHAMBERS = new Set(['house', 'senate', 'joint']);

/** Leadership first, then plain members, then ex officio. */
function roleWeight(title: string | null): number {
  if (title === 'Chair' || title === 'Co-chair') return 0;
  if (title === 'Ranking Member') return 1;
  if (title === 'Vice Chair') return 2;
  if (title === 'Ex officio') return 4;
  return 3;
}

/**
 * Bioguide ID -> the member's seats, full committees only, each carrying the
 * subcommittees the member sits on under it.
 *
 * A member listed on a subcommittee but not on its parent (it happens for ex
 * officio seats) still gets the parent as a seat, so the subcommittee is never
 * shown without the committee it belongs to.
 */
export function buildCommitteeIndex(
  committees: readonly RawCommittee[],
  membership: RawMembership,
): Map<string, CommitteeSeat[]> {
  const index = new Map<string, Map<string, CommitteeSeat>>();

  const seatFor = (bioguide: string, code: string, name: string, chamber: CommitteeSeat['chamber']) => {
    let seats = index.get(bioguide);
    if (!seats) {
      seats = new Map();
      index.set(bioguide, seats);
    }
    let seat = seats.get(code);
    if (!seat) {
      seat = { code, name, chamber, title: null, subcommittees: [] };
      seats.set(code, seat);
    }
    return seat;
  };

  for (const committee of committees) {
    const code = committee.thomas_id;
    const type = committee.type?.toLowerCase();
    if (!code || !committee.name || !type || !CHAMBERS.has(type)) continue;
    const chamber = type as CommitteeSeat['chamber'];
    const name = shortCommitteeName(committee.name);

    for (const member of membership[code] ?? []) {
      if (!member.bioguide) continue;
      seatFor(member.bioguide, code, name, chamber).title = normalizeTitle(member.title);
    }

    for (const sub of committee.subcommittees ?? []) {
      if (!sub.thomas_id || !sub.name) continue;
      for (const member of membership[`${code}${sub.thomas_id}`] ?? []) {
        if (!member.bioguide) continue;
        const title = normalizeTitle(member.title);
        seatFor(member.bioguide, code, name, chamber).subcommittees.push({
          name: sub.name.trim(),
          title,
        });
      }
    }
  }

  const result = new Map<string, CommitteeSeat[]>();
  for (const [bioguide, seats] of index) {
    const list = [...seats.values()];
    for (const seat of list) {
      seat.subcommittees.sort((a, b) => roleWeight(a.title) - roleWeight(b.title) || a.name.localeCompare(b.name));
    }
    list.sort((a, b) => roleWeight(a.title) - roleWeight(b.title) || a.name.localeCompare(b.name));
    result.set(bioguide, list);
  }
  return result;
}

/** `Financial Services · Chair`, or just the name for a plain seat. */
export function seatLabel(seat: { name: string; title: string | null }): string {
  return seat.title ? `${seat.name} · ${seat.title}` : seat.name;
}
