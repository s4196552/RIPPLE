import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { SourceId } from '../src/providers/types.ts';
import { cleanBackupAt } from '../src/store/profileValues.ts';
import type { WatchedSubject } from '../src/store/watchlist.ts';
import { followSummary } from '../src/ui/followSummary.ts';

const ORDER: SourceId[] = ['congress', 'officials', 'insider', 'policy', 'stocks', 'funds'];

function subject(source: SourceId, handle: string, muted = false, mutedUntil: number | null = null): WatchedSubject {
  return { source, handle, displayName: handle, addedAt: 0, muted, mutedUntil };
}

describe('followSummary', () => {
  it('counts per source, in the order given', () => {
    const s = followSummary(
      [subject('insider', 'AAPL'), subject('congress', 'party:republican'), subject('congress', 'all', true, 500)],
      ORDER,
    );
    assert.deepEqual(
      s.lines.map((l) => [l.key, l.count, l.muted, l.nextUnmute]),
      [
        ['congress', 2, 1, 500],
        ['insider', 1, 0, null],
      ],
    );
    assert.equal(s.total, 3);
    assert.equal(s.muted, 1);
  });

  it('counts a curated group once, however many sources it spans', () => {
    const s = followSummary(
      [subject('officials', 'group:trump'), subject('insider', 'group:trump'), subject('congress', 'group:trump')],
      ORDER,
    );
    assert.equal(s.total, 1);
    assert.equal(s.lines.length, 1);
    assert.equal(s.lines[0]!.group?.id, 'trump');
  });

  it('calls a group muted only when every part is', () => {
    const half = followSummary([subject('officials', 'group:trump', true), subject('insider', 'group:trump')], ORDER);
    assert.equal(half.muted, 0);
  });
});

describe('cleanBackupAt', () => {
  it('keeps a past moment and drops anything else', () => {
    assert.equal(cleanBackupAt({ lastBackupAt: 1_000 }, 2_000), 1_000);
    assert.equal(cleanBackupAt({ lastBackupAt: 3_000 }, 2_000), null, 'not in the future');
    assert.equal(cleanBackupAt({ lastBackupAt: '1000' }, 2_000), null);
    assert.equal(cleanBackupAt(null), null);
  });
});
