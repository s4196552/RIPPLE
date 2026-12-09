import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCommitteeIndex,
  normalizeTitle,
  seatLabel,
  shortCommitteeName,
  type RawCommittee,
  type RawMembership,
} from '../src/providers/congress/committees.ts';
import { COMMITTEE_INDUSTRIES, industryForSic, overlappingSeats } from '../src/lib/industry.ts';

/** Shaped like `committees-current.json`. */
const COMMITTEES: RawCommittee[] = [
  {
    type: 'house',
    name: 'House Committee on Financial Services',
    thomas_id: 'HSBA',
    subcommittees: [
      { name: 'Capital Markets', thomas_id: '16' },
      { name: 'Housing and Insurance', thomas_id: '04' },
    ],
  },
  { type: 'house', name: 'House Committee on the Budget', thomas_id: 'HSBU', subcommittees: [] },
  { type: 'senate', name: 'Senate Select Committee on Intelligence', thomas_id: 'SLIN' },
  { type: 'joint', name: 'Joint Economic Committee', thomas_id: 'JSEC' },
];

/** Shaped like `committee-membership-current.json`. */
const MEMBERSHIP: RawMembership = {
  HSBA: [
    { bioguide: 'H001072', title: 'Chair', rank: 1 },
    { bioguide: 'W000187', title: 'Ranking Member', rank: 1 },
    { bioguide: 'L000491', rank: 2 },
  ],
  HSBA16: [
    { bioguide: 'L000491', title: 'Chairman', rank: 1 },
    { bioguide: 'H001072', title: 'Ex Officio', rank: 9 },
  ],
  HSBA04: [{ bioguide: 'X000001', rank: 3 }],
  HSBU: [{ bioguide: 'L000491', rank: 5 }],
  SLIN: [{ bioguide: 'S000001', title: 'Vice Chairman', rank: 1 }],
};

describe('committee names and titles', () => {
  it('drops the chamber prefix', () => {
    assert.equal(shortCommitteeName('House Committee on Financial Services'), 'Financial Services');
    assert.equal(shortCommitteeName('House Committee on the Budget'), 'Budget');
    assert.equal(shortCommitteeName('Senate Select Committee on Intelligence'), 'Intelligence');
    assert.equal(shortCommitteeName('House Permanent Select Committee on Intelligence'), 'Intelligence');
    assert.equal(shortCommitteeName('Joint Committee of Congress on the Library'), 'Library');
  });

  it('keeps names that do not follow the pattern', () => {
    assert.equal(shortCommitteeName('Joint Economic Committee'), 'Joint Economic Committee');
    assert.equal(
      shortCommitteeName('Commission on Security and Cooperation in Europe'),
      'Commission on Security and Cooperation in Europe',
    );
  });

  it('collapses the roster’s spellings of each role', () => {
    assert.equal(normalizeTitle('Chairman'), 'Chair');
    assert.equal(normalizeTitle('Chairwoman'), 'Chair');
    assert.equal(normalizeTitle('Vice Chairwoman'), 'Vice Chair');
    assert.equal(normalizeTitle('Cochairman'), 'Co-chair');
    assert.equal(normalizeTitle('Ranking Member'), 'Ranking Member');
    assert.equal(normalizeTitle('Ex Officio'), 'Ex officio');
    assert.equal(normalizeTitle(undefined), null);
  });
});

describe('committee index', () => {
  const index = buildCommitteeIndex(COMMITTEES, MEMBERSHIP);

  it('gives a member every committee they sit on, leadership first', () => {
    const seats = index.get('L000491')!;
    assert.deepEqual(
      seats.map((s) => s.name),
      ['Budget', 'Financial Services'],
    );
    const fs = seats.find((s) => s.code === 'HSBA')!;
    assert.equal(fs.title, null);
    assert.deepEqual(fs.subcommittees, [{ name: 'Capital Markets', title: 'Chair' }]);
  });

  it('records the leadership role on the full committee', () => {
    const [seat] = index.get('H001072')!;
    assert.equal(seat!.title, 'Chair');
    assert.equal(seat!.chamber, 'house');
    assert.deepEqual(seat!.subcommittees, [{ name: 'Capital Markets', title: 'Ex officio' }]);
  });

  it('never shows a subcommittee without its parent committee', () => {
    const seats = index.get('X000001')!;
    assert.equal(seats.length, 1);
    assert.equal(seats[0]!.code, 'HSBA');
    assert.deepEqual(seats[0]!.subcommittees, [{ name: 'Housing and Insurance', title: null }]);
  });

  it('reads Senate and joint committees too', () => {
    assert.equal(index.get('S000001')![0]!.title, 'Vice Chair');
    assert.equal(index.get('S000001')![0]!.chamber, 'senate');
  });

  it('labels a seat with its role only when there is one', () => {
    assert.equal(seatLabel({ name: 'Financial Services', title: 'Chair' }), 'Financial Services · Chair');
    assert.equal(seatLabel({ name: 'Budget', title: null }), 'Budget');
  });
});

describe('industry overlap', () => {
  it('classifies SIC codes, with health insurers ahead of the finance block', () => {
    assert.equal(industryForSic(6022), 'banking and finance'); // state commercial banks
    assert.equal(industryForSic('6324'), 'health care'); // hospital and medical service plans
    assert.equal(industryForSic(6331), 'insurance');
    assert.equal(industryForSic(2834), 'health care'); // pharmaceutical preparations
    assert.equal(industryForSic(3674), 'technology and telecom'); // semiconductors
    assert.equal(industryForSic(3721), 'defense'); // aircraft
    assert.equal(industryForSic(1311), 'energy'); // crude petroleum and natural gas
    assert.equal(industryForSic(3711), 'transportation'); // motor vehicles
    assert.equal(industryForSic(5812), null); // eating places: no committee claimed
    assert.equal(industryForSic(null), null);
    assert.equal(industryForSic('n/a'), null);
  });

  it('matches only committees whose jurisdiction covers the industry', () => {
    const seats = buildCommitteeIndex(COMMITTEES, MEMBERSHIP).get('L000491')!;
    assert.deepEqual(
      overlappingSeats(seats, 'banking and finance').map((s) => s.code),
      ['HSBA'],
    );
    assert.deepEqual(overlappingSeats(seats, 'defense'), []);
    assert.deepEqual(overlappingSeats(seats, null), []);
  });

  it('maps only real committee codes', () => {
    // Every key must be a code from committees-current.json: House codes start
    // HS, Senate SS. A typo here would silently never match.
    for (const code of Object.keys(COMMITTEE_INDUSTRIES)) {
      assert.match(code, /^(HS|SS)[A-Z]{2}$/, code);
    }
  });
});
