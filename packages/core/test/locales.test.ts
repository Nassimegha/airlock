import { describe, it, expect } from 'vitest';
import {
  abaRoutingValid,
  aadhaarValid,
  bsnValid,
  cardValid,
  DEFAULT_LOCALES,
  detectRegex,
  euVatValid,
  ibanValid,
  itinValid,
  LOCALE_PACKS,
  luhnValid,
  nhsNumberValid,
  nirValid,
  normalizeLocales,
  resolveLocales,
  spanishIdValid,
  ssnValid,
  ukNinoValid,
  verhoeffValid,
  type DetectOptions,
} from '../src/index';

const types = (text: string, opts: DetectOptions = {}) =>
  detectRegex(text, opts).map((d) => `${d.type}:${d.text}`);

describe('validators', () => {
  it('accepts valid SSNs and ITINs, rejects void ranges', () => {
    expect(ssnValid('219-09-9999')).toBe(true);
    expect(ssnValid('000-12-3456')).toBe(false);
    expect(ssnValid('666-12-3456')).toBe(false);
    expect(ssnValid('900-12-3456')).toBe(false);
    expect(ssnValid('219-00-9999')).toBe(false);
    expect(ssnValid('219-09-0000')).toBe(false);
    expect(itinValid('901-52-1234')).toBe(true);
    expect(itinValid('901-12-1234')).toBe(false);
  });

  it('checks ABA routing numbers', () => {
    expect(abaRoutingValid('021000021')).toBe(true);
    expect(abaRoutingValid('021000022')).toBe(false);
  });

  it('checks UK National Insurance numbers', () => {
    expect(ukNinoValid('AB123456C')).toBe(true);
    expect(ukNinoValid('BG123456C')).toBe(false);
    expect(ukNinoValid('GB123456A')).toBe(false);
    expect(ukNinoValid('QQ123456C')).toBe(false);
  });

  it('checks UK NHS numbers', () => {
    expect(nhsNumberValid('943 476 5919')).toBe(true);
    expect(nhsNumberValid('943 476 5918')).toBe(false);
  });

  it('checks French NIR numbers including the key', () => {
    expect(nirValid('1 85 05 78 006 084 91')).toBe(true);
    expect(nirValid('1 85 05 78 006 084 92')).toBe(false);
    expect(nirValid('1 85 05 78 006 084')).toBe(true); // shape only, no key
  });

  it('checks Verhoeff and Aadhaar numbers', () => {
    expect(verhoeffValid('236')).toBe(true);
    expect(aadhaarValid('2345 6789 0124')).toBe(true);
    expect(aadhaarValid('2345 6789 0123')).toBe(false);
    expect(aadhaarValid('1234 5678 9012')).toBe(false); // leading 1
  });

  it('checks Spanish DNI and NIE numbers', () => {
    expect(spanishIdValid('12345678Z')).toBe(true);
    expect(spanishIdValid('12345678A')).toBe(false);
    expect(spanishIdValid('X1234567L')).toBe(true);
  });

  it('checks Dutch BSN numbers', () => {
    expect(bsnValid('111222333')).toBe(true);
    expect(bsnValid('111222334')).toBe(false);
  });

  it('checks EU VAT numbers', () => {
    expect(euVatValid('NL123456789B01')).toBe(true);
    expect(euVatValid('DE813456789')).toBe(true);
    expect(euVatValid('XX123')).toBe(false);
  });

  it('checks IBAN checksums and registry lengths', () => {
    expect(ibanValid('NL91 ABNA 0417 1643 00')).toBe(true);
    expect(ibanValid('DE89370400440532013000')).toBe(true);
    expect(ibanValid('DE00370400440532013000')).toBe(false);
  });

  it('checks Luhn and payment cards', () => {
    expect(luhnValid('79927398713')).toBe(true);
    expect(cardValid('4111 1111 1111 1111')).toBe(true);
    expect(cardValid('3782 822463 10005')).toBe(true);
    expect(cardValid('4111 1111 1111 1112')).toBe(false);
    expect(cardValid('1234 5678 9012 3')).toBe(false); // unknown issuer
  });
});

describe('locale pack US', () => {
  it('detects SSNs, labelled or bare, and rejects void ranges', () => {
    expect(types('SSN 219-09-9999')).toEqual(['NATIONAL_ID:219-09-9999']);
    expect(types('my number is 219-09-9999 ok')).toEqual(['NATIONAL_ID:219-09-9999']);
    expect(types('SSN 000-12-3456')).toEqual([]);
    expect(types('SSN 666-12-3456')).toEqual([]);
    expect(types('SSN 900-12-3456')).toEqual([]);
  });

  it('detects US phones, ZIP codes and routing numbers', () => {
    expect(types('call (312) 555-0147 now')).toEqual(['PHONE:(312) 555-0147']);
    expect(types('Evanston, IL 60201')).toEqual(['ADDRESS:Evanston, IL 60201']);
    expect(types('Routing 021000021 ok')).toEqual(['BANK_ACCOUNT:021000021']);
    expect(types('Routing 021000022 ok')).toEqual([]);
  });
});

describe('locale pack UK', () => {
  it('detects National Insurance numbers and rejects invalid prefixes', () => {
    expect(types('National Insurance number AB 12 34 56 C')).toEqual(['NATIONAL_ID:AB 12 34 56 C']);
    expect(types('NI AB123456C ok')).toEqual(['NATIONAL_ID:AB123456C']);
    expect(types('number BG 12 34 56 C')).toEqual([]);
    expect(types('number ZZ 12 34 56 A')).toEqual([]);
  });

  it('detects NHS numbers with a valid check digit', () => {
    expect(types('NHS number 943 476 5919')).toEqual(['NATIONAL_ID:943 476 5919']);
    // A bad check digit is never a NATIONAL_ID (it may still be masked as a phone-shaped number).
    expect(types('NHS number 943 476 5918').some((t) => t.startsWith('NATIONAL_ID'))).toBe(false);
  });

  it('detects UK phones, postcodes and sort codes', () => {
    expect(types('call 07700 900123 please')).toEqual(['PHONE:07700 900123']);
    expect(types('too short 01234 567')).toEqual([]);
    expect(types('14 Cavendish Road, Leeds LS6 2HQ')).toContain('ADDRESS:Leeds LS6 2HQ');
    expect(types('pay to sort code 20-45-77, account 41022389')).toEqual([
      'BANK_ACCOUNT:20-45-77',
      'BANK_ACCOUNT:41022389',
    ]);
  });
});

describe('locale pack EU', () => {
  it('detects EU IBANs and rejects bad checksums', () => {
    expect(types('pay DE89370400440532013000 now')).toEqual(['IBAN:DE89370400440532013000']);
    expect(types('pay FR1420041010050500013M02606 now')).toEqual(['IBAN:FR1420041010050500013M02606']);
    expect(types('pay NL91 ABNA 0417 1643 00 now')).toEqual(['IBAN:NL91 ABNA 0417 1643 00']);
    expect(types('pay ES9121000418450200051332 now')).toEqual(['IBAN:ES9121000418450200051332']);
    expect(types('pay DE00370400440532013000 now')).toEqual([]);
  });

  it('detects VAT numbers, Spanish IDs and continental addresses', () => {
    expect(types('VAT NL123456789B01 ok')).toEqual(['ID:NL123456789B01']);
    expect(types('DNI 12345678Z ok')).toContain('NATIONAL_ID:12345678Z');
    expect(types('lives at Hauptstraße 5, Berlin')).toContain('ADDRESS:Hauptstraße 5');
    expect(types('75008 Paris')).toContain('ADDRESS:75008 Paris');
  });
});

describe('locale pack FR', () => {
  it('detects NIR numbers with a valid key', () => {
    expect(types('sécu 1 85 05 78 006 084 91 ok')).toEqual(['NATIONAL_ID:1 85 05 78 006 084 91']);
    // A bad key is never a NATIONAL_ID (phone-shaped parts may still be masked as PHONE).
    expect(types('sécu 1 85 05 78 006 084 92 ok').some((t) => t.startsWith('NATIONAL_ID'))).toBe(false);
  });

  it('detects French phones, postcodes and SIRET', () => {
    expect(types('call 06 12 34 56 78 ok', { locales: ['FR'] })).toEqual(['PHONE:06 12 34 56 78']);
    expect(types('SIRET 732 829 320 00074 ok')).toContain('ID:732 829 320 00074');
  });

  it('detects French work-leave terms only with the pack', () => {
    expect(types("victime d'un accident du travail")).toContain('HEALTH:accident du travail');
    expect(types("victime d'un accident du travail", { locales: [] })).toEqual([]);
  });
});

describe('locale pack MA', () => {
  it('detects a Moroccan CIN with and without space', () => {
    expect(types('CIN BE 784512 and AB123456')).toEqual(['NATIONAL_ID:BE 784512', 'NATIONAL_ID:AB123456']);
  });

  it('detects a 24-digit RIB with separators', () => {
    expect(types('RIB 011 780 0000123456789012 34 ok')).toContain('BANK_ACCOUNT:011 780 0000123456789012 34');
  });

  it('does not take 23 or 25 digit runs as RIB', () => {
    expect(types('n 01178000001234567890123').some((t) => t.startsWith('BANK_ACCOUNT'))).toBe(false);
    expect(types('n 0117800000123456789012345').some((t) => t.startsWith('BANK_ACCOUNT'))).toBe(false);
  });

  it('detects a Moroccan IBAN as one span (not RIB/CIN pieces)', () => {
    expect(types('to IBAN MA64 0115 1900 0001 2345 6789 0123 today')).toEqual([
      'IBAN:MA64 0115 1900 0001 2345 6789 0123',
    ]);
  });

  it('detects +212, 00212 and 0X phone formats', () => {
    const t = types('Call +212 661 23 45 67, 00212661234567 or 06 12 34 56 78 or 0522-12-34-56.');
    expect(t).toContain('PHONE:+212 661 23 45 67');
    expect(t).toContain('PHONE:00212661234567');
    expect(t).toContain('PHONE:06 12 34 56 78');
    expect(t).toContain('PHONE:0522-12-34-56');
  });
});

describe('locale pack IN', () => {
  it('detects Aadhaar and PAN numbers', () => {
    expect(types('Aadhaar 2345 6789 0124 ok')).toEqual(['NATIONAL_ID:2345 6789 0124']);
    expect(types('Aadhaar 2345 6789 0123 ok')).toEqual([]);
    expect(types('PAN ABCPE1234F ok')).toEqual(['NATIONAL_ID:ABCPE1234F']);
  });

  it('detects Indian mobile numbers and PIN codes', () => {
    expect(types('call 98765 43210 now')).toEqual(['PHONE:98765 43210']);
    expect(types('PIN code 560001')).toEqual(['ADDRESS:560001']);
    expect(types('PIN 560001', { locales: ['IN'] })).toEqual(['ADDRESS:560001']);
    expect(types('PIN 560001', { locales: ['US'] })).toEqual([]);
  });
});

describe('international core identifiers', () => {
  it('detects passports only when labelled', () => {
    expect(types('Passport No. X1234567 issued')).toEqual(['PASSPORT:X1234567']);
    expect(types('Passeport n° AB1234567 délivré')).toEqual(['PASSPORT:AB1234567']);
    expect(types('code X1234567 here')).toEqual([]);
  });

  it('detects international phone formats', () => {
    expect(types('call +1 (312) 555-0147 now')).toContain('PHONE:+1 (312) 555-0147');
    expect(types('call +44 7700 900123 now')).toContain('PHONE:+44 7700 900123');
    expect(types('call +91 98765 43210 now')).toContain('PHONE:+91 98765 43210');
    expect(types('call 0044 7700 900123 now')).toContain('PHONE:0044 7700 900123');
    expect(types('Tel: 01 23 45 67 89 ok')).toContain('PHONE:01 23 45 67 89');
  });

  it('detects Luhn-valid cards and ignores invalid ones', () => {
    expect(types('card 4111 1111 1111 1111 ok')).toEqual(['CARD:4111 1111 1111 1111']);
    expect(types('card 3782 822463 10005 ok')).toEqual(['CARD:3782 822463 10005']);
    expect(types('card 4111 1111 1111 1112 ok')).toEqual([]);
  });
});

describe('locales option', () => {
  it('undefined means every pack (safest default)', () => {
    expect(types('CIN BE 784512')).toEqual(['NATIONAL_ID:BE 784512']);
    expect(types('SSN 219-09-9999')).toEqual(['NATIONAL_ID:219-09-9999']);
  });

  it('a disabled pack is not used for detection', () => {
    expect(types('CIN BE 784512', { locales: [] })).toEqual([]);
    expect(types('CIN BE 784512', { locales: ['US'] })).toEqual([]);
    expect(types('CIN BE 784512', { locales: ['MA'] })).toEqual(['NATIONAL_ID:BE 784512']);
  });

  it('the international core stays on with an empty pack list', () => {
    expect(types('mail a@b.co or call +33 6 12 34 56 78', { locales: [] })).toEqual([
      'EMAIL:a@b.co',
      'PHONE:+33 6 12 34 56 78',
    ]);
  });

  it('normalises locale lists from storage', () => {
    expect(DEFAULT_LOCALES).toEqual(['US', 'UK', 'EU', 'FR', 'MA', 'IN']);
    expect(LOCALE_PACKS.map((p) => p.id)).toEqual(DEFAULT_LOCALES);
    expect(LOCALE_PACKS[0]).toMatchObject({ id: 'US', label: 'United States' });
    expect(normalizeLocales(['us', 'GB', 'xx', 'MA', 'MA'])).toEqual(['US', 'UK', 'MA']);
    expect(normalizeLocales('MA')).toBe(undefined);
    expect(resolveLocales(undefined)).toEqual(DEFAULT_LOCALES);
    expect(resolveLocales(null)).toEqual(DEFAULT_LOCALES);
    expect(resolveLocales([])).toEqual([]);
  });
});
