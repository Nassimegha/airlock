import { describe, expect, it } from 'vitest';
import { DEFAULT_CUSTOM_TERMS } from '@airlock/core';
import {
  MAX_SCAN_CHARS,
  describeSummary,
  scanText,
  summarizeDetections,
  toastMessage,
  typeLabel,
  type DetectionLike,
} from '../src/lib/sensitiveSummary';

const det = (type: string, text: string, start = 0): DetectionLike => ({ type, text, start });

describe('summarizeDetections (pure, type-agnostic)', () => {
  it('counts distinct values, not occurrences', () => {
    const s = summarizeDetections([
      det('EMAIL', 'jane.doe@example.co.uk', 10),
      det('EMAIL', 'Jane.Doe@example.co.uk', 80),
      det('PHONE', '+44 20 7946 0958', 40),
      det('PHONE', '+44 (0)20 7946 0958', 120),
    ]);
    expect(s.count).toBe(3);
    expect(s.types).toEqual(['EMAIL', 'PHONE']);
    expect(s.warn).toBe(true);
  });

  it('warns on any structured or unknown type, including future locale-pack types', () => {
    for (const type of ['SSN', 'NATIONAL_ID', 'PASSPORT', 'BANK_ACCOUNT', 'CARD', 'CIN', 'RIB', 'IBAN', 'HEALTH', 'CUSTOM']) {
      expect(summarizeDetections([det(type, 'value-123')]).warn, type).toBe(true);
    }
  });

  it('does not warn on a lone date, amount or single name', () => {
    expect(summarizeDetections([det('DATE', '12/03/2026')]).warn).toBe(false);
    expect(summarizeDetections([det('MONEY', '4 800 MAD'), det('DATE', 'March 3, 2026', 20)]).warn).toBe(false);
    expect(summarizeDetections([det('PERSON', 'Mark')]).warn).toBe(false);
    expect(summarizeDetections([det('PERSON', 'Youssef El Amrani'), det('PERSON', 'youssef el amrani', 50)]).warn).toBe(false);
  });

  it('warns on two distinct names (El / Ben / Ait particles, accents folded)', () => {
    const s = summarizeDetections([
      det('PERSON', 'Youssef El Amrani', 0),
      det('PERSON', 'Fatima Aït Taleb', 30),
      det('PERSON', 'Fatima Ait Taleb', 60),
      det('ORG', 'Ben Salah Holding', 90),
    ]);
    expect(s.warn).toBe(true);
    expect(s.count).toBe(3);
  });

  it('orders types: strong first, then names, then weak, each by first appearance', () => {
    const s = summarizeDetections([
      det('DATE', '04/09/1987', 0),
      det('PERSON', 'Amina Ouazzani', 10),
      det('PHONE', '06 12 34 56 78', 40),
      det('MONEY', '€300', 60),
      det('CIN', 'BE 784512', 70),
      det('ORG', 'Clinique Al Amal', 90),
    ]);
    expect(s.types).toEqual(['PHONE', 'CIN', 'PERSON', 'ORG', 'DATE', 'MONEY']);
  });

  it('ignores empty values', () => {
    const s = summarizeDetections([det('EMAIL', '  '), det('PHONE', '--')]);
    expect(s).toMatchObject({ count: 0, warn: false, types: [] });
  });
});

describe('typeLabel (derived from the type name)', () => {
  it('uses friendly words for generic types', () => {
    expect(typeLabel('PERSON')).toBe('name');
    expect(typeLabel('ORG')).toBe('organization');
    expect(typeLabel('HEALTH')).toBe('health info');
    expect(typeLabel('MONEY')).toBe('amount');
    expect(typeLabel('CUSTOM')).toBe('team term');
  });

  it('spells out any other type, keeping codes and acronyms in capitals', () => {
    expect(typeLabel('EMAIL')).toBe('email');
    expect(typeLabel('PHONE')).toBe('phone');
    expect(typeLabel('ADDRESS')).toBe('address');
    expect(typeLabel('ID')).toBe('ID');
    expect(typeLabel('SSN')).toBe('SSN');
    expect(typeLabel('IBAN')).toBe('IBAN');
    expect(typeLabel('CIN')).toBe('CIN');
    expect(typeLabel('RIB')).toBe('RIB');
    expect(typeLabel('NATIONAL_ID')).toBe('national ID');
    expect(typeLabel('BANK_ACCOUNT')).toBe('bank account');
    expect(typeLabel('PASSPORT')).toBe('passport');
    expect(typeLabel('card')).toBe('card');
  });
});

describe('describeSummary / toastMessage', () => {
  it('reads like the toast copy', () => {
    const s = summarizeDetections([det('ID', 'Case 2026/0418', 0), det('PHONE', '+1 415 555 0132', 20), det('EMAIL', 'a@b.io', 40)]);
    expect(toastMessage(s)).toBe('This looks like it contains 3 sensitive items (ID, phone, email). Protect it?');
  });

  it('uses the singular for one item', () => {
    expect(describeSummary(summarizeDetections([det('EMAIL', 'a@b.io')])).items).toBe('1 sensitive item');
  });

  it('shows at most three kinds, then an ellipsis', () => {
    const s = summarizeDetections([
      det('SSN', '123-45-6789', 0),
      det('PHONE', '+44 20 7946 0958', 10),
      det('EMAIL', 'x@y.uk', 20),
      det('IBAN', 'DE89 3704 0044 0532 0130 00', 30),
    ]);
    expect(describeSummary(s).kinds).toBe('SSN, phone, email…');
  });

  it('merges kinds that share a label', () => {
    const s = summarizeDetections([det('PERSON', 'Jane Doe', 0), det('person', 'John Roe', 10)]);
    expect(describeSummary(s).kinds).toBe('name');
  });

  it('says "at least" when only the start of a huge paste was scanned', () => {
    expect(describeSummary(summarizeDetections([det('EMAIL', 'a@b.io')], true)).items).toBe('at least 1 sensitive item');
  });
});

describe('scanText (real rules, no network)', () => {
  const opts = { customTerms: DEFAULT_CUSTOM_TERMS };

  it('warns on an English note with an email, a UK phone and an EU IBAN', () => {
    const s = scanText(
      'Please refund Jane Doe (jane.doe@example.co.uk, +44 20 7946 0958) to IBAN DE89 3704 0044 0532 0130 00 today.',
      opts
    );
    expect(s.warn).toBe(true);
    expect(s.count).toBeGreaterThanOrEqual(3);
    expect(describeSummary(s).kinds).toContain('email');
  });

  it('warns on a US clinic note with an SSN, a +1 phone and an email', () => {
    const s = scanText(
      'Patient John Carter, SSN 123-45-6789, phone +1 (415) 555-0132, email j.carter@example.com, has type 2 diabetes.',
      opts
    );
    expect(s.warn).toBe(true);
    expect(s.count).toBeGreaterThanOrEqual(3);
  });

  it('warns on a Moroccan HR note (CIN, +212 and 06 phones, 24-digit RIB, MA IBAN, email)', () => {
    const s = scanText(
      'Youssef Benali, CIN BE 784512, +212 661 23 45 67 / 06 12 34 56 78, RIB 011 780 0000123456789012 34, ' +
        'IBAN MA64 0115 1900 0001 2345 6789 0123, y.benali@example.ma',
      opts
    );
    expect(s.warn).toBe(true);
    expect(s.count).toBeGreaterThanOrEqual(2);
  });

  it('warns on a French sick-leave note', () => {
    const s = scanText('Arrêt maladie de Mme Salma Tazi, joignable au 06 12 34 56 78 ou salma.tazi@example.fr.', opts);
    expect(s.warn).toBe(true);
  });

  it('stays quiet on ordinary prose, dates and amounts, and on already-masked text', () => {
    expect(scanText('Can you explain how photosynthesis works?', opts)).toMatchObject({ count: 0, warn: false });
    expect(scanText('Mark the ticket as done and ship it on Monday.', opts).warn).toBe(false);
    expect(scanText('Release planned for 12/03/2026 with a budget of 4 800 EUR.', opts).warn).toBe(false);
    expect(scanText('[PERSON_1] called [PHONE_1] about [ID_1] and [EMAIL_1].', opts).warn).toBe(false);
  });

  it('only scans the beginning of a huge paste', () => {
    const filler = 'lorem ipsum '.repeat(Math.ceil(MAX_SCAN_CHARS / 12) + 10);
    const late = scanText(filler + ' jane.doe@example.co.uk', opts);
    expect(late).toMatchObject({ partial: true, count: 0, warn: false });
    const early = scanText('jane.doe@example.co.uk ' + filler, opts);
    expect(early).toMatchObject({ partial: true, warn: true });
  });
});
