import { describe, expect, it } from 'vitest';
import { analyze, leakCheck, maskAnalysis, DEFAULT_CUSTOM_TERMS, SAMPLE_CASES } from '@airlock/core';
import { maskedCopyText } from '../src/lib/maskedCopy';

const customTerms = DEFAULT_CUSTOM_TERMS;
const word = (s: string) => new RegExp(`(?<![\\p{L}\\p{N}])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu');

/** Rules-only masking (Basic protection), optionally with a fake on-device model. */
async function mask(text: string, nanoItems?: { type: string; text: string }[], allow: string[] = []) {
  const nanoGenerate = nanoItems ? async () => JSON.stringify(nanoItems) : undefined;
  const analysis = await analyze(text, '', { customTerms, nanoGenerate });
  return { analysis, masked: maskAnalysis(analysis, allow) };
}

describe('maskedCopyText', () => {
  it('copies the masked text of every sample case without any detected original value', async () => {
    for (const sample of SAMPLE_CASES) {
      const { masked } = await mask(sample.text);
      const copy = maskedCopyText(masked, { customTerms });
      expect(copy.ok, sample.id).toBe(true);
      if (!copy.ok) continue;
      expect(masked.text.entities.length, sample.id).toBeGreaterThan(0);
      for (const e of masked.text.entities) expect(copy.text, `${sample.id}: ${e.type}`).not.toMatch(word(e.text));
      expect(leakCheck(copy.text, masked.vault, { customTerms }).ok, sample.id).toBe(true);
    }
  });

  it('masks an English note with an email, a UK phone and an EU IBAN', async () => {
    const text = 'Refund Jane Doe (jane.doe@example.co.uk, +44 20 7946 0958) to IBAN DE89 3704 0044 0532 0130 00.';
    const { masked } = await mask(text, [{ type: 'PERSON', text: 'Jane Doe' }]);
    const copy = maskedCopyText(masked, { customTerms });
    expect(copy.ok).toBe(true);
    if (!copy.ok) return;
    for (const value of ['Jane Doe', 'jane.doe@example.co.uk', '+44 20 7946 0958', 'DE89 3704 0044 0532 0130 00']) {
      expect(copy.text).not.toContain(value);
    }
    expect(copy.text).toMatch(/\[[A-Z_]+_\d+\]/);
    expect(copy.text).toContain('Refund ');
  });

  it('never lets a value detected in a Moroccan note through (CIN, +212, RIB, MA IBAN, names with El/Ben)', async () => {
    const text =
      'Mr Youssef Ben Brahim (CIN BE 784512) and Fatima Zahra El Idrissi: call +212 661 23 45 67, ' +
      'pay RIB 011 780 0000123456789012 34 or IBAN MA64 0115 1900 0001 2345 6789 0123, mail y.benbrahim@example.ma.';
    const { masked } = await mask(text, [
      { type: 'PERSON', text: 'Youssef Ben Brahim' },
      { type: 'PERSON', text: 'Fatima Zahra El Idrissi' },
    ]);
    const copy = maskedCopyText(masked, { customTerms });
    expect(copy.ok).toBe(true);
    if (!copy.ok) return;
    expect(copy.text).not.toContain('y.benbrahim@example.ma');
    expect(copy.text).not.toMatch(word('Youssef Ben Brahim'));
    expect(copy.text).not.toMatch(word('Idrissi'));
    for (const e of masked.text.entities) expect(copy.text, e.type).not.toMatch(word(e.text));
    expect(leakCheck(copy.text, masked.vault, { customTerms }).ok).toBe(true);
  });

  it('keeps values the user marked as not sensitive, and still masks identifiers', async () => {
    const text = 'Dr Laila Bennani reviewed the case. Reach her at l.bennani@example.org.';
    const allow = ['laila bennani'];
    const { masked } = await mask(text, [{ type: 'PERSON', text: 'Laila Bennani' }], allow);
    const copy = maskedCopyText(masked, { customTerms, allowValues: allow });
    expect(copy.ok).toBe(true);
    if (!copy.ok) return;
    expect(copy.text).toContain('Laila Bennani');
    expect(copy.text).not.toContain('l.bennani@example.org');
  });

  it('returns the masked text unchanged when nothing is left to fix', async () => {
    const { masked } = await mask('Email jane.doe@example.co.uk about the invoice.');
    const copy = maskedCopyText(masked, { customTerms });
    expect(copy).toEqual({ ok: true, text: masked.text.maskedText, remediated: 0 });
  });
});
