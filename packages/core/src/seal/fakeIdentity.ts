// Deterministic fake identities for "fake mode" sealing: instead of [PERSON_1], sealed text
// can carry locale-plausible stand-ins ("Sarah Mitchell", "sarah.mitchell412@example.com").
// - Deterministic: the same (type, value) always maps to the same fake (FNV-1a hash plus a
//   seeded PRNG, no randomness, no Date), so a request and its reply rehydrate consistently.
// - Safe: fakes never embed the original and always fail the real validators (broken IBAN
//   mod-97 checksum, Luhn-invalid cards, reserved phone ranges, @example.com emails), so a
//   fake can never be mistaken for a real identifier.
// - Local only: the mapper and its reverse map stay on the device. Registered fakes are passed
//   to leakCheck (LeakCheckOptions.fakes) so they never produce pattern findings; original
//   values in the payload still fail.
import type { EntityType, LocaleId } from '../types';
import { ALL_LOCALES } from '../types';
import { normalizeValue, stripAccents } from '../tokenVault';
import { aadhaarValid, ibanChecksumValid, luhnValid, nirValid, spanishIdValid } from '../validators';

export type FakeLocale = LocaleId | 'INTL';

export function resolveFakeLocale(locale?: string | null): FakeLocale {
  const id = String(locale ?? '').trim().toUpperCase();
  return (ALL_LOCALES as string[]).includes(id) ? (id as LocaleId) : 'INTL';
}

export interface FakeOriginal {
  type: EntityType;
  value: string;
}

/** Anything leakCheck accepts as registered fakes: a mapper or a plain list. */
export type FakeRegistry = FakeMapper | readonly string[];

export function resolveFakeList(fakes: FakeRegistry | undefined): readonly string[] {
  if (!fakes) return [];
  return fakes instanceof FakeMapper ? fakes.list() : fakes;
}

interface NameList {
  first: string[];
  last: string[];
}

const NAMES: Record<FakeLocale, NameList> = {
  US: {
    first: ['James', 'Mary', 'Robert', 'Linda', 'Michael', 'Sarah'],
    last: ['Mitchell', 'Carter', 'Bennett', 'Harper', 'Coleman', 'Sullivan'],
  },
  UK: {
    first: ['Oliver', 'Amelia', 'George', 'Isla', 'Harry', 'Poppy'],
    last: ['Bennett', 'Hughes', 'Whitfield', 'Thornton', 'Ellis', 'Harwood'],
  },
  EU: {
    first: ['Pieter', 'Maria', 'Jan', 'Anna', 'Marco', 'Elena'],
    last: ['van der Berg', 'de la Cruz', 'Novak', 'Rossi', 'Lindqvist', 'Kowalski'],
  },
  FR: {
    first: ['Jean', 'Marie', 'Pierre', 'Sophie', 'Lucas', 'Camille'],
    last: ['Dupont', 'Moreau', 'Lefebvre', 'Dubois', 'Fontaine', 'Rousseau'],
  },
  MA: {
    first: ['Youssef', 'Salma', 'Omar', 'Khadija', 'Mehdi', 'Sara'],
    last: ['Benali', 'Chraibi', 'El Fassi', 'Bennani', 'Tazi', 'Idrissi'],
  },
  IN: {
    first: ['Aarav', 'Diya', 'Arjun', 'Priya', 'Rohan', 'Ananya'],
    last: ['Sharma', 'Patel', 'Iyer', 'Reddy', 'Nair', 'Gupta'],
  },
  INTL: {
    first: ['John', 'Jane', 'Alex', 'Sam', 'Jordan', 'Taylor'],
    last: ['Doe', 'Roe', 'Smith', 'Jones', 'Brown', 'Taylor'],
  },
};

const ORG_NAMES = [
  'Northgate',
  'BlueRiver',
  'Greenfield',
  'Redwood',
  'Silverline',
  'Clearwater',
  'Highland',
  'Stonebridge',
];
const ORG_SUFFIX: Record<FakeLocale, string> = {
  US: 'Inc.',
  UK: 'Ltd',
  EU: 'GmbH',
  FR: 'SAS',
  MA: 'SARL',
  IN: 'Pvt Ltd',
  INTL: 'Inc.',
};

const HEALTH_FAKES = [
  'seasonal allergies',
  'common cold',
  'mild headache',
  'sprained ankle',
  'hay fever',
  'upset stomach',
];

/** IBAN country per locale (registry length included). Locales without IBANs reuse GB. */
const IBAN_COUNTRY: Record<FakeLocale, { cc: string; len: number }> = {
  US: { cc: 'GB', len: 22 },
  UK: { cc: 'GB', len: 22 },
  EU: { cc: 'DE', len: 22 },
  FR: { cc: 'FR', len: 27 },
  MA: { cc: 'MA', len: 28 },
  IN: { cc: 'GB', len: 22 },
  INTL: { cc: 'NL', len: 18 },
};

/** FNV-1a 32-bit hash: stable across runs, platforms and processes. */
function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mulberry32: deterministic digit stream from a seed. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;

function pick<T>(r: Rng, arr: readonly T[]): T {
  return arr[Math.floor(r() * arr.length)];
}

function digits(r: Rng, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += Math.floor(r() * 10);
  return s;
}

function letters(r: Rng, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += String.fromCharCode(65 + Math.floor(r() * 26));
  return s;
}

function int(r: Rng, min: number, max: number): number {
  return min + Math.floor(r() * (max - min + 1));
}

const pad2 = (n: number): string => String(n).padStart(2, '0');
const group4 = (s: string): string => s.replace(/(.{4})(?=.)/g, '$1 ');

function fakePerson(r: Rng, locale: FakeLocale): string {
  return `${pick(r, NAMES[locale].first)} ${pick(r, NAMES[locale].last)}`;
}

function fakeOrg(r: Rng, locale: FakeLocale): string {
  return `${pick(r, ORG_NAMES)} ${ORG_SUFFIX[locale]}`;
}

function fakeEmail(r: Rng, locale: FakeLocale): string {
  const clean = (s: string): string =>
    stripAccents(s)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.|\.$/g, '');
  const first = clean(pick(r, NAMES[locale].first)) || 'user';
  const last = clean(pick(r, NAMES[locale].last)) || 'example';
  return `${first}.${last}${int(r, 100, 999)}@example.com`;
}

/** Reserved-range phones (US 555-01XX, UK 07700 900XXX) or visibly fake blocks elsewhere. */
function fakePhone(r: Rng, locale: FakeLocale): string {
  switch (locale) {
    case 'US':
      return `(${int(r, 200, 989)}) 555-01${digits(r, 2)}`;
    case 'UK':
      return `07700 900${digits(r, 3)}`;
    case 'FR':
      return `06 ${digits(r, 2)} 00 00 ${digits(r, 2)}`;
    case 'MA':
      return `+212 600 000 0${digits(r, 2)}`;
    case 'IN':
      return `6${digits(r, 4)} 100${digits(r, 2)}`;
    case 'EU':
      return `6${digits(r, 2)} 100 2${digits(r, 2)}`;
    case 'INTL':
      return `+1 (555) 010-${digits(r, 4)}`;
  }
}

/**
 * Locale-plausible IBAN whose mod-97 checksum is broken. Varying the last digit covers ten
 * distinct remainders, so a failing digit is always found.
 */
function fakeIban(r: Rng, locale: FakeLocale): string {
  const { cc, len } = IBAN_COUNTRY[locale];
  const bban = cc === 'GB' ? `${letters(r, 4)}${digits(r, len - 8)}` : digits(r, len - 4);
  const head = `${cc}${digits(r, 2)}${bban.slice(0, -1)}`;
  const start = Number(bban[bban.length - 1]);
  for (let i = 0; i < 10; i++) {
    const candidate = `${head}${(start + i) % 10}`;
    if (!ibanChecksumValid(candidate)) return group4(candidate);
  }
  return group4(`${head}${(start + 1) % 10}`);
}

/** Visa-looking 16-digit number that fails the Luhn check (so cardValid fails too). */
function fakeCard(r: Rng): string {
  const head = `4${digits(r, 14)}`;
  const start = Math.floor(r() * 10);
  for (let i = 0; i < 10; i++) {
    const candidate = `${head}${(start + i) % 10}`;
    if (!luhnValid(candidate)) return group4(candidate);
  }
  return group4(`${head}${(start + 1) % 10}`);
}

/** National IDs in never-issued or checksum-broken form, so every real validator rejects them. */
function fakeNationalId(r: Rng, locale: FakeLocale): string {
  switch (locale) {
    case 'US':
      // 666 area: never issued, rejected by both ssnValid and itinValid.
      return `666-${digits(r, 2)}-${digits(r, 4)}`;
    case 'UK':
      // ZZ prefix: fictional format, rejected by ukNinoValid.
      return `ZZ ${digits(r, 2)} ${digits(r, 2)} ${digits(r, 2)} ${pick(r, ['A', 'B', 'C', 'D'])}`;
    case 'FR': {
      // NIR body with a wrong key (exactly one key in a hundred is valid).
      const body =
        `${pick(r, ['1', '2'])}${digits(r, 2)}${pad2(int(r, 1, 12))}` +
        `${pad2(int(r, 1, 95))}${digits(r, 3)}${digits(r, 3)}`;
      const start = int(r, 0, 99);
      for (let i = 0; i < 100; i++) {
        const key = pad2((start + i) % 100);
        if (!nirValid(`${body}${key}`)) return `${group4(body)} ${key}`;
      }
      return `${group4(body)} 99`;
    }
    case 'MA':
      return `${letters(r, 2)} ${digits(r, 6)}`;
    case 'IN': {
      // Aadhaar shape (12 digits, first 2-9) with a broken Verhoeff check digit.
      const head = `${int(r, 2, 9)}${digits(r, 10)}`;
      const start = Math.floor(r() * 10);
      for (let i = 0; i < 10; i++) {
        const candidate = `${head}${(start + i) % 10}`;
        if (!aadhaarValid(candidate)) return group4(candidate);
      }
      return group4(`${head}${(start + 1) % 10}`);
    }
    case 'EU': {
      // Spanish DNI shape with a wrong mod-23 letter.
      const num = digits(r, 8);
      const start = Math.floor(r() * 26);
      for (let i = 0; i < 26; i++) {
        const candidate = `${num}${String.fromCharCode(65 + ((start + i) % 26))}`;
        if (!spanishIdValid(candidate)) return candidate;
      }
      return `${num}Z`;
    }
    case 'INTL':
      // 000 area: never issued.
      return `000-${digits(r, 2)}-${digits(r, 4)}`;
  }
}

function fakePassport(r: Rng, locale: FakeLocale): string {
  if (locale === 'FR' || locale === 'MA') return `${letters(r, 2)}00${digits(r, 5)}`;
  return `00${digits(r, 7)}`;
}

function fakeBankAccount(r: Rng): string {
  const c = `00${digits(r, 8)}`;
  return `${c.slice(0, 4)} ${c.slice(4, 8)} ${c.slice(8)}`;
}

function fakeId(r: Rng): string {
  return `REF-00${digits(r, 4)}`;
}

function fakeAddress(r: Rng, locale: FakeLocale): string {
  const n = int(r, 1, 199);
  switch (locale) {
    case 'US':
      return `${n} Example Street, Springfield, IL 55555`;
    case 'UK':
      return `${n} Example Road, London Z9 9ZZ`;
    case 'FR':
      return `${n} rue de l'Exemple, 75000 Paris`;
    case 'MA':
      return `${n} Hay El Fath, 99999 Casablanca`;
    case 'IN':
      return `${n} Example Road, Mumbai - 999 999`;
    case 'EU':
      return `Musterstrasse ${n}, 00000 Berlin`;
    case 'INTL':
      return `${n} Example Street, Springfield`;
  }
}

function fakeMoney(r: Rng, original: string): string {
  const m = /[$€£¥₹]|(MAD|DHS?|USD|EUR|GBP|INR|CHF|CAD|AUD)\b/i.exec(original);
  const currency = m ? (m[1] ? m[1].toUpperCase() : m[0]) : '$';
  const amount = `${int(r, 100, 999)}.${pad2(int(r, 10, 99))}`;
  return /^[A-Z]+$/.test(currency) ? `${amount} ${currency}` : `${currency}${amount}`;
}

function fakeDate(r: Rng): string {
  return `${pad2(int(r, 1, 28))}/${pad2(int(r, 1, 12))}/${int(r, 1950, 2009)}`;
}

function fakeHealth(r: Rng): string {
  return pick(r, HEALTH_FAKES);
}

function fakeGeneric(r: Rng): string {
  return `Example ${int(r, 100, 999)}`;
}

function generateFake(
  type: EntityType,
  seed: string,
  locale: FakeLocale,
  original: string,
  attempt: number
): string {
  const r = mulberry32(hash32(`${seed}\n${attempt}`));
  switch (type) {
    case 'PERSON':
      return fakePerson(r, locale);
    case 'ORG':
      return fakeOrg(r, locale);
    case 'EMAIL':
      return fakeEmail(r, locale);
    case 'PHONE':
      return fakePhone(r, locale);
    case 'IBAN':
      return fakeIban(r, locale);
    case 'CARD':
      return fakeCard(r);
    case 'NATIONAL_ID':
      return fakeNationalId(r, locale);
    case 'PASSPORT':
      return fakePassport(r, locale);
    case 'BANK_ACCOUNT':
      return fakeBankAccount(r);
    case 'ID':
      return fakeId(r);
    case 'ADDRESS':
      return fakeAddress(r, locale);
    case 'MONEY':
      return fakeMoney(r, original);
    case 'DATE':
      return fakeDate(r);
    case 'HEALTH':
      return fakeHealth(r);
    case 'CUSTOM':
    case 'OTHER':
      return fakeGeneric(r);
  }
}

export class FakeMapper {
  private forward = new Map<string, string>();
  private reverse = new Map<string, FakeOriginal>();
  private fakes: string[] = [];

  get size(): number {
    return this.fakes.length;
  }

  /**
   * Returns the deterministic fake for a (type, value) pair, creating it on first use.
   * The same pair always yields the same fake; the locale only applies on first use.
   * The fake is never equal to the input (case-insensitive) and never embeds it.
   */
  toFake(type: EntityType, value: string, locale?: FakeLocale | (string & {}) | null): string {
    const raw = value.trim();
    const key = `${type}:${normalizeValue(type, raw)}`;
    const existing = this.forward.get(key);
    if (existing !== undefined) return existing;
    const fakeLocale = resolveFakeLocale(locale);
    const seed = `${type}\n${normalizeValue(type, raw)}`;
    let candidate = generateFake(type, seed, fakeLocale, raw, 0);
    for (let attempt = 1; candidate.toLowerCase() === raw.toLowerCase() || this.reverse.has(candidate.toLowerCase()); attempt++) {
      if (attempt >= 100) {
        candidate = `${candidate} (${attempt})`;
        break;
      }
      candidate = generateFake(type, seed, fakeLocale, raw, attempt);
    }
    this.forward.set(key, candidate);
    this.reverse.set(candidate.toLowerCase(), { type, value: raw });
    this.fakes.push(candidate);
    return candidate;
  }

  /** Returns the original (type, value) behind a fake, or undefined when unknown. */
  fromFake(fake: string): FakeOriginal | undefined {
    const found = this.reverse.get(fake.trim().toLowerCase());
    return found ? { ...found } : undefined;
  }

  /** Every fake created so far, in creation order (for LeakCheckOptions.fakes). */
  list(): readonly string[] {
    return [...this.fakes];
  }
}
