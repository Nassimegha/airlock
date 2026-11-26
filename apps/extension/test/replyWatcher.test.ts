import { describe, expect, it } from 'vitest';
import {
  collectBatchNodes,
  splitRestored,
  type MutationLike,
} from '../src/lib/replyWatcher';

describe('splitRestored', () => {
  it('marks the restored values and leaves the rest plain', () => {
    expect(splitRestored('Call Youssef Benali tomorrow.', ['Youssef Benali'])).toEqual([
      { text: 'Call ', restored: false },
      { text: 'Youssef Benali', restored: true },
      { text: ' tomorrow.', restored: false },
    ]);
  });

  it('finds every occurrence of every value', () => {
    const parts = splitRestored('Ada wrote to ada@example.com from Ada.', ['ada@example.com', 'Ada']);
    expect(parts.filter((p) => p.restored).map((p) => p.text)).toEqual(['Ada', 'ada@example.com', 'Ada']);
    expect(parts.map((p) => p.text).join('')).toBe('Ada wrote to ada@example.com from Ada.');
  });

  it('prefers the longest match on overlap', () => {
    const parts = splitRestored('Invoice Example 100 (1) is due.', ['Example 100', 'Example 100 (1)']);
    expect(parts).toEqual([
      { text: 'Invoice ', restored: false },
      { text: 'Example 100 (1)', restored: true },
      { text: ' is due.', restored: false },
    ]);
  });

  it('returns one plain segment when nothing matches', () => {
    expect(splitRestored('Nothing here.', ['Youssef Benali'])).toEqual([{ text: 'Nothing here.', restored: false }]);
    expect(splitRestored('Nothing here.', [])).toEqual([{ text: 'Nothing here.', restored: false }]);
  });

  it('ignores empty and single-character values', () => {
    expect(splitRestored('abc', ['', ' ', 'a'])).toEqual([{ text: 'abc', restored: false }]);
  });
});

describe('collectBatchNodes', () => {
  const mutation = (type: string, target: object, added: object[] = []): MutationLike => ({
    type,
    target,
    addedNodes: added,
  });

  it('collects added nodes and changed-text targets', () => {
    const added = { kind: 'added' };
    const target = { kind: 'target' };
    const nodes = collectBatchNodes([mutation('childList', {}, [added]), mutation('characterData', target)]);
    expect(nodes).toEqual([added, target]);
  });

  it('dedupes and ignores attribute records', () => {
    const shared = { kind: 'shared' };
    const nodes = collectBatchNodes([
      mutation('childList', {}, [shared]),
      mutation('characterData', shared),
      mutation('attributes', { kind: 'other' }),
    ]);
    expect(nodes).toEqual([shared]);
  });

  it('caps the batch so a huge stream cannot freeze the page', () => {
    const added = Array.from({ length: 10 }, (_, i) => ({ i }));
    expect(collectBatchNodes([mutation('childList', {}, added)], 4)).toHaveLength(4);
  });
});
