// Corpus test (V2 section 7): every fixture in ../fixtures must mask fully with the
// rule-based pipeline, pass the leak check, and rehydrate. Fixtures are plain JSON
// with no dependency on this package, so Android can reuse them as-is.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { leakCheck, regexMask, rehydrate, TokenVault } from '../src/index';

export interface CorpusFixture {
  id: string;
  locale: string;
  text: string;
  mustMask: string[];
  description?: string;
  customTerms?: string[];
  /**
   * "values" when name-alias merging restores the longest seen form instead of the
   * exact text (e.g. "Ms Carter" rehydrates as "Emily Carter"): the test then
   * asserts every mustMask value is restored rather than an exact round-trip.
   */
  roundTrip?: 'exact' | 'values';
}

const dir = join(dirname(fileURLToPath(import.meta.url)), '../fixtures');
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .sort();
const fixtures: CorpusFixture[] = files.map(
  (f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as CorpusFixture
);

function maskFixture(f: CorpusFixture): { maskedText: string; vault: TokenVault } {
  const vault = new TokenVault();
  const { maskedText } = regexMask(f.text, { customTerms: f.customTerms ?? [] }, vault);
  return { maskedText, vault };
}

describe('corpus', () => {
  it('holds at least 40 fixtures across the six locales', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(40);
    const locales = new Set(fixtures.map((f) => f.locale));
    expect([...locales].sort()).toEqual(['EU', 'FR', 'IN', 'MA', 'UK', 'US']);
  });

  it('has well-formed fixtures', () => {
    const ids = new Set<string>();
    for (const f of fixtures) {
      expect(f.id).toMatch(/^[a-z]{2}-\d{2}$/);
      expect(ids.has(f.id)).toBe(false);
      ids.add(f.id);
      expect(typeof f.text).toBe('string');
      expect(f.text.length).toBeGreaterThan(0);
      expect(Array.isArray(f.mustMask)).toBe(true);
      expect(f.mustMask.length).toBeGreaterThan(0);
      for (const v of f.mustMask) expect(f.text).toContain(v);
    }
  });

  it.each(fixtures)('$id masks every sensitive value', (f) => {
    const { maskedText } = maskFixture(f);
    for (const v of f.mustMask) expect(maskedText).not.toContain(v);
  });

  it.each(fixtures)('$id passes the leak check', (f) => {
    const { maskedText, vault } = maskFixture(f);
    const result = leakCheck(maskedText, vault, { customTerms: f.customTerms ?? [] });
    // Hints are redacted by design (first letters + dots), safe to show on failure.
    expect(result.ok, `leak findings: ${JSON.stringify(result.findings)}`).toBe(true);
  });

  it.each(fixtures)('$id rehydrates', (f) => {
    const { maskedText, vault } = maskFixture(f);
    const restored = rehydrate(maskedText, vault);
    if (f.roundTrip === 'values') {
      for (const v of f.mustMask) expect(restored).toContain(v);
    } else {
      expect(restored).toBe(f.text);
    }
  });
});
