import { describe, it, expect } from 'vitest';
import {
  aadhaarValid,
  cardValid,
  FakeMapper,
  ibanValid,
  itinValid,
  leakCheck,
  luhnValid,
  nirValid,
  resolveFakeLocale,
  sanitizePayload,
  spanishIdValid,
  ssnValid,
  TokenVault,
  ukNinoValid,
  type EntityType,
  type LocaleId,
} from '../src/index';

const LOCALES: (LocaleId | undefined)[] = ['US', 'UK', 'EU', 'FR', 'MA', 'IN', undefined];

describe('resolveFakeLocale', () => {
  it('resolves known ids case-insensitively, falls back to INTL', () => {
    expect(resolveFakeLocale('us')).toBe('US');
    expect(resolveFakeLocale('MA')).toBe('MA');
    expect(resolveFakeLocale('xx')).toBe('INTL');
    expect(resolveFakeLocale(undefined)).toBe('INTL');
    expect(resolveFakeLocale(null)).toBe('INTL');
  });
});

describe('FakeMapper determinism', () => {
  it('maps the same value+type to the same fake, on any instance', () => {
    const a = new FakeMapper();
    const b = new FakeMapper();
    const first = a.toFake('PERSON', 'Youssef Benali', 'MA');
    expect(a.toFake('PERSON', 'Youssef Benali', 'MA')).toBe(first);
    expect(b.toFake('PERSON', 'Youssef Benali', 'MA')).toBe(first);
  });

  it('is stable across equivalent forms (case, phone prefixes, separators)', () => {
    const a = new FakeMapper();
    expect(a.toFake('PERSON', 'sarah mitchell', 'US')).toBe(a.toFake('PERSON', 'Sarah Mitchell', 'US'));
    expect(a.toFake('PHONE', '+212 661-23-45-67', 'MA')).toBe(a.toFake('PHONE', '0661234567', 'MA'));
    expect(a.toFake('IBAN', 'nl91abna0417164300')).toBe(a.toFake('IBAN', 'NL91 ABNA 0417 1643 00'));
  });

  it('gives locale-plausible families per locale', () => {
    const a = new FakeMapper();
    expect(a.toFake('PHONE', '+1 415-555-2671', 'US')).toMatch(/^\(\d{3}\) 555-01\d{2}$/);
    expect(a.toFake('PHONE', '+44 20 7946 0958', 'UK')).toMatch(/^07700 900\d{3}$/);
    expect(a.toFake('ORG', 'Acme France Corp', 'FR')).toMatch(/ SAS$/);
    expect(a.toFake('ORG', 'Acme Morocco Corp', 'MA')).toMatch(/ SARL$/);
  });

  it('keeps one fake per value: the locale only applies on first use', () => {
    const a = new FakeMapper();
    const first = a.toFake('PERSON', 'Youssef Benali', 'MA');
    expect(a.toFake('PERSON', 'Youssef Benali', 'UK')).toBe(first);
  });
});

describe('fake formats and validator failures', () => {
  const inputs = ['alpha-1', 'bravo-2', 'charlie-3', 'delta-4', 'echo-5'];

  it('generates @example.com emails', () => {
    for (const locale of LOCALES) {
      const a = new FakeMapper();
      for (const v of inputs) {
        const fake = a.toFake('EMAIL', `user.${v}@gmail.com`, locale);
        expect(fake).toMatch(/^[a-z0-9.]+@example\.com$/);
      }
    }
  });

  it('generates reserved-range or visibly fake phones per locale', () => {
    const shapes: Record<string, RegExp> = {
      US: /^\(\d{3}\) 555-01\d{2}$/,
      UK: /^07700 900\d{3}$/,
      FR: /^06 \d{2} 00 00 \d{2}$/,
      MA: /^\+212 600 000 0\d{2}$/,
      IN: /^6\d{4} 100\d{2}$/,
      EU: /^6\d{2} 100 2\d{2}$/,
      INTL: /^\+1 \(555\) 010-\d{4}$/,
    };
    for (const locale of LOCALES) {
      const a = new FakeMapper();
      for (const v of inputs) {
        const fake = a.toFake('PHONE', `+99 000 000 ${v}`, locale);
        expect(fake).toMatch(shapes[locale ?? 'INTL']);
      }
    }
  });

  it('generates IBANs with a broken mod-97 checksum', () => {
    const lengths: Record<string, number> = { US: 22, UK: 22, EU: 22, FR: 27, MA: 28, IN: 22, INTL: 18 };
    for (const locale of LOCALES) {
      const a = new FakeMapper();
      for (const v of inputs) {
        const fake = a.toFake('IBAN', `XX00 seed ${v}`, locale);
        expect(fake).toMatch(/^[A-Z]{2}\d{2}( [A-Z0-9]{4})+( [A-Z0-9]{2,3})?$/);
        expect(fake.replace(/ /g, '')).toHaveLength(lengths[locale ?? 'INTL']);
        expect(ibanValid(fake)).toBe(false);
      }
    }
  });

  it('generates Luhn-invalid card numbers', () => {
    const a = new FakeMapper();
    for (const locale of LOCALES) {
      for (const v of inputs) {
        const fake = a.toFake('CARD', `411111111111${v}`, locale);
        expect(fake).toMatch(/^4\d{3} \d{4} \d{4} \d{4}$/);
        expect(luhnValid(fake)).toBe(false);
        expect(cardValid(fake)).toBe(false);
      }
    }
  });

  it('generates national IDs that fail the real validators', () => {
    const a = new FakeMapper();
    for (const v of inputs) {
      const us = a.toFake('NATIONAL_ID', `us-${v}`, 'US');
      expect(us).toMatch(/^666-\d{2}-\d{4}$/);
      expect(ssnValid(us)).toBe(false);
      expect(itinValid(us)).toBe(false);

      const uk = a.toFake('NATIONAL_ID', `uk-${v}`, 'UK');
      expect(uk).toMatch(/^ZZ \d{2} \d{2} \d{2} [A-D]$/);
      expect(ukNinoValid(uk)).toBe(false);

      const fr = a.toFake('NATIONAL_ID', `fr-${v}`, 'FR');
      expect(fr.replace(/\D/g, '')).toHaveLength(15);
      expect(nirValid(fr)).toBe(false);

      const ma = a.toFake('NATIONAL_ID', `ma-${v}`, 'MA');
      expect(ma).toMatch(/^[A-Z]{2} \d{6}$/);

      const ina = a.toFake('NATIONAL_ID', `in-${v}`, 'IN');
      expect(ina).toMatch(/^[2-9]\d{3} \d{4} \d{4}$/);
      expect(aadhaarValid(ina)).toBe(false);

      const eu = a.toFake('NATIONAL_ID', `eu-${v}`, 'EU');
      expect(eu).toMatch(/^\d{8}[A-Z]$/);
      expect(spanishIdValid(eu)).toBe(false);

      const intl = a.toFake('NATIONAL_ID', `intl-${v}`);
      expect(intl).toMatch(/^000-\d{2}-\d{4}$/);
      expect(ssnValid(intl)).toBe(false);
    }
  });

  it('generates plausible shapes for the remaining types', () => {
    const a = new FakeMapper();
    expect(a.toFake('PERSON', 'Youssef Benali', 'MA')).toMatch(/^\S+( \S+)+$/);
    expect(a.toFake('ORG', 'Acme Corp', 'UK')).toMatch(/\S Ltd$/);
    expect(a.toFake('PASSPORT', 'X4782091', 'US')).toMatch(/^[A-Z0-9 ]{6,12}$/);
    expect(a.toFake('BANK_ACCOUNT', '41022389')).toMatch(/^\d{4} \d{4} \d{2}$/);
    expect(a.toFake('ID', '2026-CV-0418')).toMatch(/^REF-\d+$/);
    expect(a.toFake('ADDRESS', '14 Cavendish Road, Leeds', 'UK')).toContain('Z9 9ZZ');
    expect(a.toFake('MONEY', 'EUR 1,250,000')).toContain('EUR');
    expect(a.toFake('MONEY', '$42.50')).toMatch(/^\$\d+\.\d{2}$/);
    expect(a.toFake('DATE', '03/14/1985')).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    expect(a.toFake('HEALTH', 'type 2 diabetes')).not.toBe('');
    expect(a.toFake('CUSTOM', 'Project Falcon')).toMatch(/^Example \d+$/);
    expect(a.toFake('OTHER', '???')).toMatch(/^Example \d+$/);
  });

  it('never returns a fake equal to the input, even for fake-looking inputs', () => {
    const a = new FakeMapper();
    const adversarial: [EntityType, string, LocaleId?][] = [
      ['PERSON', 'Sarah Mitchell', 'US'],
      ['PERSON', 'John Smith', undefined],
      ['EMAIL', 'sarah.mitchell412@example.com', 'US'],
      ['PHONE', '(312) 555-0147', 'US'],
      ['PHONE', '07700 900123', 'UK'],
      ['IBAN', 'GB29 NWBK 6016 1331 9240 12', 'UK'],
      ['CARD', '4111 1111 1111 1111'],
      ['NATIONAL_ID', '666-12-3456', 'US'],
      ['NATIONAL_ID', 'ZZ 12 34 56 C', 'UK'],
      ['ADDRESS', '12 Example Street, Springfield'],
      ['MONEY', '$100.00'],
      ['DATE', '01/02/2003'],
    ];
    for (const [type, value, locale] of adversarial) {
      const fake = a.toFake(type, value, locale);
      expect(fake.toLowerCase()).not.toBe(value.toLowerCase());
      expect(fake).not.toBe('');
    }
  });
});

describe('FakeMapper round-trip', () => {
  it('maps fakes back to their originals', () => {
    const a = new FakeMapper();
    const pairs: [EntityType, string, LocaleId?][] = [
      ['PERSON', 'Youssef Benali', 'MA'],
      ['EMAIL', 'emily.carter@gmail.com', 'US'],
      ['PHONE', '+44 20 7946 0958', 'UK'],
      ['IBAN', 'NL91 ABNA 0417 1643 00', 'EU'],
      ['CARD', '4532 0151 1283 0366'],
    ];
    for (const [type, value, locale] of pairs) {
      const fake = a.toFake(type, value, locale);
      expect(a.fromFake(fake)).toEqual({ type, value });
      expect(a.fromFake(fake.toUpperCase())).toEqual({ type, value });
    }
    expect(a.fromFake('nobody here')).toBeUndefined();
  });
});

describe('fakes and leakCheck', () => {
  const ORIGINALS: [EntityType, string, LocaleId?][] = [
    ['EMAIL', 'emily.carter@gmail.com', 'US'],
    ['PHONE', '+1 312-786-4590', 'US'],
    ['PHONE', '+44 20 7946 0958', 'UK'],
    ['IBAN', 'MA64 0115 1900 0001 2345 6789 0123', 'MA'],
    ['NATIONAL_ID', 'BE 784512', 'MA'],
    ['PASSPORT', 'X4782091', 'US'],
    ['BANK_ACCOUNT', '41022389', 'UK'],
  ];

  function setup() {
    const vault = new TokenVault();
    const mapper = new FakeMapper();
    const fakes = new Map<string, string>();
    for (const [type, value, locale] of ORIGINALS) {
      vault.tokenFor(type, value);
      fakes.set(`${type}:${value}`, mapper.toFake(type, value, locale));
    }
    const fake = (type: EntityType, value: string): string => fakes.get(`${type}:${value}`) as string;
    const payload =
      `Contact ${fake('EMAIL', 'emily.carter@gmail.com')} or call ${fake('PHONE', '+1 312-786-4590')} ` +
      `or ${fake('PHONE', '+44 20 7946 0958')}. IBAN ${fake('IBAN', 'MA64 0115 1900 0001 2345 6789 0123')}, ` +
      `CIN ${fake('NATIONAL_ID', 'BE 784512')}, Passport ${fake('PASSPORT', 'X4782091')}, ` +
      `Account No. ${fake('BANK_ACCOUNT', '41022389')}.`;
    return { vault, mapper, payload };
  }

  it('fails a fully-faked payload without registered fakes (pattern findings)', () => {
    const { vault, payload } = setup();
    const check = leakCheck(payload, vault);
    expect(check.ok).toBe(false);
    expect(check.findings.some((f) => f.reason === 'pattern')).toBe(true);
  });

  it('passes a fully-faked payload with a FakeMapper or a plain list', () => {
    const { vault, mapper, payload } = setup();
    expect(leakCheck(payload, vault, { fakes: mapper }).ok).toBe(true);
    expect(leakCheck(payload, vault, { fakes: mapper.list() }).ok).toBe(true);
  });

  it('still fails when any original value is present', () => {
    const { vault, mapper, payload } = setup();
    for (const [, value] of ORIGINALS) {
      const tainted = `${payload} Also: ${value}.`;
      const check = leakCheck(tainted, vault, { fakes: mapper });
      expect(check.ok).toBe(false);
      expect(check.findings.some((f) => f.reason === 'original-value')).toBe(true);
    }
  });

  it('threads fakes through sanitizePayload', () => {
    const { vault, mapper, payload } = setup();
    const clean = sanitizePayload(payload, vault, { fakes: mapper });
    expect(clean.check.ok).toBe(true);
    expect(clean.remediated).toBe(0);
    expect(clean.payload).toBe(payload);

    const tainted = `${payload} Also: emily.carter@gmail.com.`;
    const fixed = sanitizePayload(tainted, vault, { fakes: mapper });
    expect(fixed.check.ok).toBe(true);
    expect(fixed.remediated).toBeGreaterThan(0);
    expect(fixed.payload).toContain('[EMAIL_1]');
    expect(fixed.payload).not.toContain('emily.carter@gmail.com');
    for (const f of mapper.list()) expect(fixed.payload).toContain(f);
  });
});
