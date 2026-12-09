import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TRUMP_GROUP } from '../src/groups/curated.ts';
import { buildSections, searchable } from '../src/lib/globalSearch.ts';
import type { SourceId, SubjectResult } from '../src/providers/types.ts';

const hit = (source: SourceId, handle: string, displayName = handle): SubjectResult => ({
  source,
  handle,
  displayName,
});

const groupHandle = `group:${TRUMP_GROUP.id}`;
const [first, second] = TRUMP_GROUP.sources;

describe('global search', () => {
  it('needs two characters before it searches', () => {
    assert.equal(searchable(''), false);
    assert.equal(searchable(' n '), false);
    assert.equal(searchable('nv'), true);
  });

  it('keeps the given source order and drops empty sources', () => {
    const sections = buildSections(
      { stocks: [hit('stocks', 'NVDA')], congress: [hit('congress', 'pelosi-nancy')], insider: [] },
      ['congress', 'insider', 'stocks'],
    );
    assert.deepEqual(
      sections.map((s) => s.key),
      ['congress', 'stocks'],
    );
  });

  it('caps each source', () => {
    const many = Array.from({ length: 10 }, (_, i) => hit('stocks', `T${i}`));
    const [section] = buildSections({ stocks: many }, ['stocks'], 4);
    assert.equal(section!.data.length, 4);
  });

  it('shows a curated group once, first, whichever sources find it', () => {
    const sections = buildSections(
      {
        [first!]: [hit(first!, groupHandle, 'Group'), hit(first!, 'someone')],
        [second!]: [hit(second!, groupHandle, 'Group')],
      },
      [first!, second!],
    );
    assert.equal(sections[0]!.key, 'groups');
    assert.equal(sections[0]!.data.length, 1);
    assert.equal(sections[0]!.data[0]!.source, first);
    assert.ok(sections.slice(1).every((s) => s.data.every((r) => r.handle !== groupHandle)));
  });

  it('drops a repeated handle within a source', () => {
    const [section] = buildSections({ stocks: [hit('stocks', 'NVDA'), hit('stocks', 'nvda')] }, ['stocks']);
    assert.equal(section!.data.length, 1);
  });
});
