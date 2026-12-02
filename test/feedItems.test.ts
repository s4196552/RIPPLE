import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { filerKey, groupFilers } from '../src/lib/feedItems.ts';
import type { Signal } from '../src/providers/types.ts';

function trade(id: string, trader: string, ticker = 'AAPL', handle = 'party:republican'): Signal {
  return {
    id,
    source: 'congress',
    actor: { handle, displayName: trader, subtitle: null, avatarUrl: null },
    text: `${trader} sold ${ticker}.`,
    url: 'https://example.com',
    timestamp: 1,
    ticker,
    trade: {
      traderName: trader,
      traderTitle: null,
      traderPhotoUrl: null,
      action: 'sell',
      discretionary: true,
      kindLabel: 'SALE',
    },
  };
}

function policy(id: string): Signal {
  return {
    id,
    source: 'policy',
    actor: { handle: 'executive-orders', displayName: 'The White House', subtitle: null, avatarUrl: null },
    text: 'An order.',
    url: 'https://example.com',
    timestamp: 1,
  };
}

describe('groupFilers', () => {
  it('puts one member’s trades in one item, where the newest one was', () => {
    const items = groupFilers([
      trade('a', 'Maria Elvira Salazar', 'BRK.B'),
      policy('p'),
      trade('b', 'Maria Elvira Salazar', 'BIIB'),
      trade('c', 'Josh Gottheimer', 'AMAT'),
    ]);
    assert.deepEqual(
      items.map((i) => i.kind),
      ['filer', 'signal', 'signal'],
    );
    const first = items[0]!;
    assert.equal(first.kind, 'filer');
    if (first.kind === 'filer') assert.deepEqual(first.signals.map((s) => s.id), ['a', 'b']);
  });

  it('leaves a member with a single trade as an ordinary card', () => {
    const items = groupFilers([trade('a', 'Josh Gottheimer'), trade('b', 'Maria Elvira Salazar')]);
    assert.ok(items.every((i) => i.kind === 'signal'));
  });

  it('groups by the trader, not the subject that fetched them', () => {
    // Both under the Republicans subject, so the actor handle is the same.
    assert.notEqual(filerKey(trade('a', 'Maria Elvira Salazar')), filerKey(trade('b', 'Brian Mast')));
    assert.equal(filerKey(policy('p')), null);
  });

  it('gives every item a key no other item has', () => {
    const items = groupFilers([trade('a', 'X'), trade('b', 'X'), trade('c', 'Y'), policy('p')]);
    assert.equal(new Set(items.map((i) => i.key)).size, items.length);
  });
});
