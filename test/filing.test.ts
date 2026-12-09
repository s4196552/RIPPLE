import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  accountLabel,
  assetName,
  dayDate,
  disclosureLag,
  disclosureAt,
  isLate,
  isoDate,
  partyTag,
  rowDate,
  spokenDate,
  withoutParty,
} from '../src/lib/filing.ts';
import type { Signal } from '../src/providers/types.ts';

const DAY = 86_400_000;
const FILED = Date.UTC(2026, 7, 21);

function trade(lagDays: number | null, extra: Partial<Signal> = {}): Signal {
  return {
    id: 'congress:x',
    source: 'congress',
    actor: { handle: 'p', displayName: 'Nancy Pelosi' },
    text: 'Nancy Pelosi bought BE · Bloom Energy ($1,000,001 - $5,000,000) on 2026-07-24.',
    url: 'https://example.test',
    timestamp: FILED,
    ticker: 'BE',
    trade: {
      traderName: 'Nancy Pelosi',
      action: 'buy',
      discretionary: true,
      kindLabel: 'PURCHASE',
      assetName: 'BE',
      tradedAt: lagDays === null ? null : FILED - lagDays * DAY,
      disclosedAt: FILED,
    },
    ...extra,
  };
}

describe('disclosureLag', () => {
  it('does not infer a filing date from the transaction timestamp', () => {
    const s = trade(0);
    s.trade!.disclosedAt = null;
    assert.equal(disclosureAt(s), null);
    assert.equal(disclosureLag(s), null);
    delete s.trade!.disclosedAt;
    assert.equal(disclosureAt(s), null, 'ambiguous old cached trades stay unknown');
    s.text += ' Disclosed 0 days later.';
    assert.equal(disclosureAt(s), FILED, 'old cache with an explicit disclosure remains readable');
  });
  it('reads an old cached late filing, whose sentence goes on past "later"', () => {
    const s = trade(60);
    delete s.trade!.disclosedAt;
    s.text += ' Disclosed 60 days later — past the 45-day STOCK Act deadline.';
    assert.equal(disclosureAt(s), FILED);
    assert.equal(disclosureLag(s), 60);
  });
  it('counts days from trade to disclosure', () => {
    assert.equal(disclosureLag(trade(28)), 28);
  });

  it('is unknown without a trade date', () => {
    assert.equal(disclosureLag(trade(null)), null);
  });
});

describe('isLate', () => {
  it('flags a congress trade past 45 days', () => {
    assert.equal(isLate(trade(52)), true);
    assert.equal(isLate(trade(45)), false);
  });

  it('trusts the provider badge', () => {
    assert.equal(isLate(trade(null, { badges: ['LATE FILING'] })), true);
  });
});

describe('partyTag', () => {
  it('reads the party out of a subtitle', () => {
    assert.equal(partyTag('CA-11 · Democrat'), 'DEM');
    assert.equal(partyTag('OH-7 · Republican'), 'REP');
    assert.equal(partyTag('VT · Independent'), 'IND');
    assert.equal(partyTag('Director'), null);
    assert.equal(partyTag(null), null);
    assert.equal(partyTag('Trades filed by Republican members'), null, 'a party is not a member');
  });

  it('drops the party word that the tag replaces', () => {
    assert.equal(withoutParty('CA-11 · Democrat'), 'CA-11');
    assert.equal(withoutParty('CEO'), 'CEO');
  });
});

describe('assetName', () => {
  it('recovers the company a congress trade names in its sentence', () => {
    assert.equal(assetName(trade(28)), 'Bloom Energy');
  });

  it('prefers a real asset name over the ticker', () => {
    const s = trade(28);
    s.trade!.assetName = 'NVIDIA Corporation';
    assert.equal(assetName(s), 'NVIDIA Corporation');
  });
});

describe('isoDate', () => {
  it('prints the date as filings do', () => {
    assert.equal(isoDate(FILED), '2026-08-21');
  });
});

describe('dayDate', () => {
  it('reads the calendar day in UTC, so no time zone can move it', () => {
    assert.equal(dayDate(Date.UTC(2026, 8, 22)), '22 Sep 2026');
    assert.equal(dayDate(Date.UTC(2026, 0, 1, 23, 59)), '1 Jan 2026', 'and never splits across lines');
  });
});

describe('rowDate', () => {
  const NOW = Date.UTC(2026, 11, 8);

  it('names the month and leaves out this year', () => {
    assert.equal(rowDate(Date.UTC(2026, 6, 24), NOW), '24 Jul');
  });

  it('keeps the year when it is not this one', () => {
    assert.equal(rowDate(Date.UTC(2025, 11, 30), NOW), '30 Dec 2025');
  });
});

describe('spokenDate', () => {
  it('spells the month out for a screen reader', () => {
    assert.equal(spokenDate(Date.UTC(2026, 8, 22)), '22 September 2026');
  });
});

describe('accountLabel', () => {
  it('names an account that is not the member’s own', () => {
    const spouse = trade(5, { text: 'Nancy Pelosi bought BE · Bloom Energy ($1,001 - $15,000) on 2026-07-24 in a spouse’s account.' });
    assert.equal(accountLabel(spouse), 'Spouse’s account');
    const child = trade(5, { text: 'X sold Y on 2026-07-24 in a dependent child’s account. Disclosed 3 days later.' });
    assert.equal(accountLabel(child), 'Dependent child’s account');
  });

  it('says nothing for the member’s own account', () => {
    assert.equal(accountLabel(trade(5)), null);
  });
});
