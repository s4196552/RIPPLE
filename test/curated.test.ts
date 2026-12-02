import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CURATED_GROUPS,
  TRUMP_ALLIES,
  TRUMP_COMPANIES,
  TRUMP_FILERS,
  TRUMP_GROUP,
  TRUMP_OFFICIALS,
  curatedGroup,
  groupHandle,
  groupMatches,
  groupPart,
  reachOf,
  withGroupParts,
} from '../src/groups/curated.ts';
import { parseScope, scopeIncludes, type Legislator } from '../src/providers/congress/roster.ts';
import { groupGlyph, subjectGlyph } from '../src/ui/groupGlyph.ts';

const legislator = (bioguide: string): Legislator => ({
  bioguide,
  name: 'Someone',
  surname: 'Someone',
  party: 'Republican',
  state: 'LA',
  district: 4,
  chamber: 'house',
  website: null,
  firstServed: null,
  termEnds: null,
});

describe('curated groups', () => {
  it('resolves a handle only in the sources the group has a part in', () => {
    assert.equal(curatedGroup('officials', 'group:trump'), TRUMP_GROUP);
    assert.equal(curatedGroup('congress', 'Group:Trump'), TRUMP_GROUP);
    assert.equal(curatedGroup('insider', 'group:trump'), TRUMP_GROUP);
    assert.equal(curatedGroup('stocks', 'group:trump'), null);
    assert.equal(curatedGroup('congress', 'party:republican'), null);
    assert.equal(curatedGroup('congress', 'group:nobody'), null);
  });

  it('gives every part the same handle and name, so the watchlist can rejoin them', () => {
    for (const group of CURATED_GROUPS) {
      const parts = group.sources.map((src) => groupPart(group, src));
      assert.ok(parts.every((p) => p.handle === groupHandle(group) && p.displayName === group.label));
      assert.ok(parts.every((p) => p.subtitle), 'every part says what it covers');
    }
  });

  it('follows Trump Media whole, and the family by their own filer IDs', () => {
    assert.deepEqual(
      TRUMP_COMPANIES.filter((c) => c.everyone).map((c) => c.ticker),
      ['DJT'],
    );
    assert.equal(new Set(TRUMP_COMPANIES.map((c) => c.ticker)).size, TRUMP_COMPANIES.length);
    for (const f of TRUMP_FILERS) assert.match(f.cik, /^\d{10}$/, f.name);
  });

  it('surfaces in search on its name, not on a short ticker', () => {
    assert.equal(groupMatches(TRUMP_GROUP, ''), true, 'listed before anything is typed');
    assert.equal(groupMatches(TRUMP_GROUP, 'trump'), true);
    assert.equal(groupMatches(TRUMP_GROUP, 'Trump circle'), true);
    assert.equal(groupMatches(TRUMP_GROUP, 'circ'), true);
    for (const ticker of ['CI', 'R', 'U', 'MP', 'ump']) {
      assert.equal(groupMatches(TRUMP_GROUP, ticker), false, ticker);
    }
  });

  it('files every official the way OGE spells them', () => {
    for (const o of TRUMP_OFFICIALS) assert.match(o.name, /^[^,]+, \S/, o.name);
    assert.equal(TRUMP_OFFICIALS[0]!.name, 'Trump, Donald J');
  });
});

describe('acting on a group from one of its parts', () => {
  it('reaches every part, from whichever source it starts', () => {
    const all = TRUMP_GROUP.sources.map((source) => ({ source, handle: 'group:trump' }));
    assert.deepEqual(reachOf('insider', 'group:trump'), all);
    assert.deepEqual(reachOf('congress', 'Group:Trump'), all);
  });

  it('leaves an ordinary subject alone', () => {
    assert.deepEqual(reachOf('insider', 'DJT'), [{ source: 'insider', handle: 'DJT' }]);
  });

  it('follows every part when one is followed', () => {
    const one = { source: 'officials' as const, handle: 'group:trump', displayName: 'x' };
    const aapl = { source: 'insider' as const, handle: 'AAPL', displayName: 'Apple' };
    const out = withGroupParts([one, aapl]);
    assert.deepEqual(
      out.map((r) => `${r.source}:${r.handle}`),
      ['officials:group:trump', 'insider:group:trump', 'congress:group:trump', 'insider:AAPL'],
    );
  });
});

describe('the Congress part', () => {
  it('parses as a group and admits only its listed members', () => {
    const scope = parseScope('group:trump');
    assert.equal(scope.kind, 'group');
    assert.equal(scopeIncludes(scope, legislator('J000299')), true);
    assert.equal(scopeIncludes(scope, legislator('P000197')), false);
    // An unmatched filer can never be claimed for the group.
    assert.equal(scopeIncludes(scope, null), false);
    assert.ok(TRUMP_ALLIES.size > 0);
  });
});

describe('the group’s mark', () => {
  it('is the same in every part, and set apart from an official’s own', () => {
    const marks = TRUMP_GROUP.sources.map((src) => JSON.stringify(groupGlyph(src, 'group:trump')));
    assert.equal(new Set(marks).size, 1);
    assert.notDeepEqual(subjectGlyph('officials', 'trump_donald-j'), groupGlyph('officials', 'group:trump'));
  });
});
