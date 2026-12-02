import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { policyKicker } from '../src/ui/policyCard.ts';

describe('policyKicker', () => {
  it('names an executive order by type and number, and leaves neither as a badge', () => {
    assert.deepEqual(policyKicker(['EXECUTIVE ORDER', 'EO 14433']), { kicker: 'Executive order 14433', rest: [] });
  });

  it('names other documents by their type alone', () => {
    assert.deepEqual(policyKicker(['PROCLAMATION']), { kicker: 'Proclamation', rest: [] });
  });

  it('keeps badges it does not say', () => {
    assert.deepEqual(policyKicker(['MEMORANDUM', 'AMENDED']).rest, ['AMENDED']);
  });

  it('has no kicker when there is nothing to name', () => {
    assert.deepEqual(policyKicker(undefined), { kicker: null, rest: [] });
  });
});
