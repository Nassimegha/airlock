import { describe, it, expect } from 'vitest';
import {
  analyze,
  buildMask,
  canonicalToken,
  classifyTask,
  countByType,
  decideRoute,
  DEFAULT_CUSTOM_TERMS,
  detectRegex,
  flushOutbox,
  leakCheck,
  locateSpans,
  maskAnalysis,
  MemoryOutboxStore,
  nanoDetect,
  NANO_TYPES,
  normalizeEntityTypes,
  normalizeNanoType,
  parseNanoJson,
  regexMask,
  rehydrate,
  rehydrateDetailed,
  resolveOverlaps,
  run,
  SAMPLE_CASES,
  sanitizePayload,
  STRUCTURED_TYPES,
  TokenVault,
  tokenTypeOf,
  type Detection,
  type DetectOptions,
  type EntityType,
} from '../src/index';

const types = (text: string, opts: DetectOptions = {}) =>
  detectRegex(text, opts).map((d) => `${d.type}:${d.text}`);

describe('regexMask — international core', () => {
  it('detects international phones and emails', () => {
    const t = types('Reach +33 6 12 34 56 78 or jane.doe+hr@example.co.uk');
    expect(t).toContain('PHONE:+33 6 12 34 56 78');
    expect(t).toContain('EMAIL:jane.doe+hr@example.co.uk');
  });

  it('detects money in MAD / DH / EUR', () => {
    const t = types('Pay 4 800 MAD, 1 250 000 DH and €300 but not 2026.');
    expect(t).toContain('MONEY:4 800 MAD');
    expect(t).toContain('MONEY:1 250 000 DH');
    expect(t.some((x) => x.includes('2026'))).toBe(false);
  });

  it('detects English and French health terms and "treated for X"', () => {
    const t = types('After his diabetes diagnosis he took sick leave. She was treated for hypertension since 2021.');
    expect(t).toContain('HEALTH:diabetes');
    expect(t).toContain('HEALTH:sick leave');
    expect(t).toContain('HEALTH:hypertension');
    expect(types('Il est en arrêt maladie pour une chirurgie.')).toContain('HEALTH:arrêt maladie');
  });

  it('detects people by title, first name list and cue words', () => {
    const t = types('Mr Benali met Youssef El Amrani and patient Salwa Tazi with Dr Laila Bennani.');
    expect(t).toContain('PERSON:Benali');
    expect(t).toContain('PERSON:Youssef El Amrani');
    expect(t).toContain('PERSON:Salwa Tazi');
    expect(t).toContain('PERSON:Laila Bennani');
  });

  it('detects names with particles and apostrophes', () => {
    expect(types('Pieter van der Berg arrived.')).toContain('PERSON:Pieter van der Berg');
    expect(types('Maria de la Cruz called.')).toContain('PERSON:Maria de la Cruz');
    expect(types("Dr O'Neil arrived.")).toContain("PERSON:O'Neil");
    expect(types('Mr McDonald arrived.')).toContain('PERSON:McDonald');
  });

  it('keeps possessives outside person names', () => {
    expect(regexMask("Omar Chraibi's lawyer").maskedText).toBe("[PERSON_1]'s lawyer");
  });

  it('masks full dates such as birth dates', () => {
    expect(regexMask('born 04/09/1987 or 12 March 2026').maskedText).toBe('born [DATE_1] or [DATE_2]');
  });

  it('detects addresses and case numbers', () => {
    const t = types('He lives at 27 Rue Ibn Batouta, 20250 Casablanca. File: Dossier n° 2026/0418.');
    expect(t.some((x) => x.startsWith('ADDRESS:27 Rue Ibn Batouta'))).toBe(true);
    expect(t).toContain('ID:2026/0418');
  });

  it('detects organisations by suffix', () => {
    const t = types('Client of Van der Berg Logistics B.V. and Northwind Traders Ltd.');
    expect(t).toContain('ORG:Van der Berg Logistics B.V.');
    expect(t).toContain('ORG:Northwind Traders Ltd.');
  });

  it('masks team custom terms, case-insensitive, and swallows the code after "n°"', () => {
    const t = types('Project ARGAN and dossier n° 77/B2 for argan', { customTerms: ['Argan', 'Dossier n°'] });
    expect(t).toContain('CUSTOM:ARGAN');
    expect(t).toContain('CUSTOM:argan');
    expect(t).toContain('CUSTOM:dossier n° 77/B2');
  });

  it('masks the default custom terms', () => {
    expect(DEFAULT_CUSTOM_TERMS).toEqual(['Project Falcon', 'Case No.']);
    const t = types('Memo: Case No. 2026-CV-0418 (Project Falcon)', { customTerms: DEFAULT_CUSTOM_TERMS });
    expect(t).toContain('CUSTOM:Case No. 2026-CV-0418');
    expect(t).toContain('CUSTOM:Project Falcon');
  });

  it('handles no-break spaces in phones and amounts (French formatting)', () => {
    const nbsp = '\xA0';
    const narrow = String.fromCharCode(0x202f);
    expect(types(`Tél${nbsp}: 06${nbsp}12${nbsp}34${nbsp}56${nbsp}78`)).toContain(`PHONE:06${nbsp}12${nbsp}34${nbsp}56${nbsp}78`);
    expect(types(`Joindre +33${nbsp}6${nbsp}12${nbsp}34${nbsp}56${nbsp}78`)).toContain(`PHONE:+33${nbsp}6${nbsp}12${nbsp}34${nbsp}56${nbsp}78`);
    expect(types(`Total 1${narrow}250${narrow}000${nbsp}€`)).toContain(`MONEY:1${narrow}250${narrow}000${nbsp}€`);
  });

  it('respects the entity type filter for non-structured types', () => {
    expect(types('Mr Smith likes diabetes', { types: ['PERSON'] })).toEqual(['PERSON:Smith']);
  });

  it('always keeps structured identifiers, whatever the filter says', () => {
    expect(types('Call 0612345678 or a@b.co', { types: ['EMAIL'] })).toEqual([
      'PHONE:0612345678',
      'EMAIL:a@b.co',
    ]);
  });

  it('understands legacy type names (CIN, RIB) in the filter', () => {
    expect(types('CIN BE 784512', { types: ['CIN' as EntityType] })).toEqual(['NATIONAL_ID:BE 784512']);
    expect(normalizeEntityTypes(['cin', 'RIB', 'PERSON', 'bogus'])).toEqual([
      'NATIONAL_ID',
      'BANK_ACCOUNT',
      'PERSON',
    ]);
  });

  it('exports the structured set for UIs', () => {
    expect(STRUCTURED_TYPES).toEqual(['EMAIL', 'PHONE', 'IBAN', 'BANK_ACCOUNT', 'CARD', 'NATIONAL_ID', 'PASSPORT']);
  });
});

describe('overlap resolution', () => {
  const d = (type: Detection['type'], start: number, end: number): Detection => ({
    type,
    start,
    end,
    text: '',
    source: 'rule',
  });

  it('keeps the container type when one span covers the other', () => {
    const r = resolveOverlaps('Youssef Benali is here', [d('PERSON', 0, 14), d('CUSTOM', 8, 14)]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ type: 'PERSON', start: 0, end: 14, text: 'Youssef Benali' });
  });

  it('merges partial overlaps into the union with the highest priority type', () => {
    const r = resolveOverlaps('abcdefghij', [d('ADDRESS', 0, 6), d('PHONE', 4, 10)]);
    expect(r).toEqual([expect.objectContaining({ type: 'PHONE', start: 0, end: 10 })]);
  });
});

describe('tokenVault', () => {
  it('gives the same token to the same value, normalised', () => {
    const v = new TokenVault();
    expect(v.tokenFor('PHONE', '+212 661 23 45 67')).toBe('[PHONE_1]');
    expect(v.tokenFor('PHONE', '0661234567')).toBe('[PHONE_1]');
    expect(v.tokenFor('NATIONAL_ID', 'be784512')).toBe('[NATIONAL_ID_1]');
    expect(v.tokenFor('NATIONAL_ID', 'BE 784512')).toBe('[NATIONAL_ID_1]');
    expect(v.tokenFor('IBAN', 'nl91abna0417164300')).toBe('[IBAN_1]');
    expect(v.tokenFor('IBAN', 'NL91 ABNA 0417 1643 00')).toBe('[IBAN_1]');
  });

  it('merges name aliases: "Benali" and "Mr Benali" reuse "Youssef Benali"', () => {
    const m = regexMask('Youssef Benali called. Later Mr Benali said Benali agrees.');
    expect(m.maskedText).toBe('[PERSON_1] called. Later Mr [PERSON_1] said [PERSON_1] agrees.');
  });

  it('merges aliases across surname particles', () => {
    const m = regexMask('Pieter van der Berg arrived. Later Mr van der Berg left.');
    expect(m.maskedText).toBe('[PERSON_1] arrived. Later Mr [PERSON_1] left.');
  });

  it('merges "Mc Donald" with "McDonald" and "O\'Neil" spellings', () => {
    const v = new TokenVault();
    expect(v.tokenFor('PERSON', 'Ronald Mc Donald')).toBe('[PERSON_1]');
    expect(v.tokenFor('PERSON', 'McDonald')).toBe('[PERSON_1]');
    expect(v.tokenFor('PERSON', "Sean O'Neil")).toBe('[PERSON_2]');
    expect(v.tokenFor('PERSON', 'Sean Oneil')).toBe('[PERSON_2]');
  });

  it('aliases a custom term into the detected person', () => {
    const m = regexMask('Youssef Benali and the Benali file', { customTerms: ['Benali'] });
    expect(new Set(m.entities.map((e) => e.token))).toEqual(new Set(['[PERSON_1]']));
  });

  it('keeps an ambiguous surname separate', () => {
    const v = new TokenVault();
    v.tokenFor('PERSON', 'Youssef Benali');
    v.tokenFor('PERSON', 'Amina Benali');
    expect(v.tokenFor('PERSON', 'Benali')).toBe('[PERSON_3]');
  });

  it('joins an unambiguous surname to its person', () => {
    const v = new TokenVault();
    v.tokenFor('PERSON', 'Emily Carter');
    v.tokenFor('PERSON', 'Laura Mitchell');
    expect(v.tokenFor('PERSON', 'Carter')).toBe('[PERSON_1]');
  });

  it('merges aliases across Arabic and Spanish particles (El, Ben, de la)', () => {
    expect(regexMask('Youssef El Amrani signed. Mr El Amrani left.').maskedText).toBe('[PERSON_1] signed. Mr [PERSON_1] left.');
    expect(regexMask('Karim Ben Salah signed. Mr Ben Salah left.').maskedText).toBe('[PERSON_1] signed. Mr [PERSON_1] left.');
    expect(regexMask('Maria de la Cruz signed. Ms de la Cruz left.').maskedText).toBe('[PERSON_1] signed. Ms [PERSON_1] left.');
  });

  it('keeps a surname separate when two people in the same text share it', () => {
    expect(regexMask('Emily Carter and Daniel Carter met. Carter left.').maskedText).toBe(
      '[PERSON_1] and [PERSON_2] met. [PERSON_3] left.'
    );
  });

  it('normalises amounts without merging different ones', () => {
    const v = new TokenVault();
    expect(v.tokenFor('MONEY', '€300')).toBe('[MONEY_1]');
    expect(v.tokenFor('MONEY', '€3')).toBe('[MONEY_2]');
    expect(v.tokenFor('MONEY', '4\xA0800 MAD')).toBe('[MONEY_3]');
    expect(v.tokenFor('MONEY', '4800 MAD')).toBe('[MONEY_3]');
  });

  it('numbers tokens in order of appearance', () => {
    const m = regexMask('Karim Tazi then Youssef Benali Haddad');
    expect(m.maskedText).toBe('[PERSON_1] then [PERSON_2]');
  });

  it('serialises and restores', () => {
    const v = new TokenVault();
    v.tokenFor('EMAIL', 'a@b.co');
    const v2 = TokenVault.fromJSON(v.toJSON());
    expect(v2.get('EMAIL_1')?.value).toBe('a@b.co');
    expect(v2.tokenFor('EMAIL', 'x@y.co')).toBe('[EMAIL_2]');
  });

  it('canonicalises tokens with two-word types', () => {
    expect(canonicalToken('[NATIONAL_ID_2]')).toBe('[NATIONAL_ID_2]');
    expect(canonicalToken('[national id 2]')).toBe('[NATIONAL_ID_2]');
    expect(canonicalToken('[BANK-ACCOUNT-2]')).toBe('[BANK_ACCOUNT_2]');
    expect(canonicalToken('person 1')).toBe('[PERSON_1]');
    expect(canonicalToken('nothing here')).toBe(null);
    expect(tokenTypeOf('national id')).toBe('NATIONAL_ID');
    expect(tokenTypeOf('BANK-ACCOUNT')).toBe('BANK_ACCOUNT');
  });

  it('counts entities by type', () => {
    const m = regexMask('Call Emily Carter on (312) 555-0147 about SSN 219-09-9999');
    expect(countByType(m.entities)).toMatchObject({ PERSON: 1, PHONE: 1, NATIONAL_ID: 1 });
  });
});

describe('rehydrate', () => {
  const v = new TokenVault();
  v.tokenFor('PERSON', 'Youssef Benali');
  v.tokenFor('PHONE', '+212 661 23 45 67');
  v.tokenFor('NATIONAL_ID', 'BE 784512');
  v.tokenFor('BANK_ACCOUNT', '011780000012345678901234');

  it('restores bracketed, bare, spaced, lowercase-bracketed and escaped variants', () => {
    expect(rehydrate('Dear [PERSON_1], call PERSON_1 at [PHONE 1].', v)).toBe(
      'Dear Youssef Benali, call Youssef Benali at +212 661 23 45 67.'
    );
    expect(rehydrate('Hi [person_1] / \\[PERSON_1\\] / 【PERSON_1】', v)).toBe(
      'Hi Youssef Benali / Youssef Benali / Youssef Benali'
    );
  });

  it('restores two-word token types in every variant', () => {
    expect(rehydrate('ID [NATIONAL_ID_1] ok', v)).toBe('ID BE 784512 ok');
    expect(rehydrate('ID NATIONAL_ID_1 ok', v)).toBe('ID BE 784512 ok');
    expect(rehydrate('ID [national id 1] ok', v)).toBe('ID BE 784512 ok');
    expect(rehydrate('bank [BANK-ACCOUNT-1] ok', v)).toBe('bank 011780000012345678901234 ok');
  });

  it('keeps round brackets and possessives', () => {
    expect(rehydrate("The employee (PERSON_1) and [PERSON_1]'s manager", v)).toBe(
      "The employee (Youssef Benali) and Youssef Benali's manager"
    );
  });

  it('leaves unknown tokens and plain prose alone', () => {
    const r = rehydrateDetailed('[PERSON_9] met a person 1 time', v);
    expect(r.text).toBe('[PERSON_9] met a person 1 time');
    expect(r.unknown).toEqual(['[PERSON_9]']);
  });
});

describe('leakCheck', () => {
  it('passes a properly masked payload', () => {
    const m = regexMask('Youssef Benali, CIN BE 784512, +212 661 23 45 67');
    expect(leakCheck(m.maskedText, undefined).ok).toBe(true);
  });

  it('catches an original value and a surname alone', () => {
    const v = new TokenVault();
    v.tokenFor('PERSON', 'Youssef Benali');
    const r = leakCheck('Reply to [PERSON_1]. Note: benali is upset.', v);
    expect(r.ok).toBe(false);
    expect(r.findings[0]).toMatchObject({ type: 'PERSON', reason: 'original-value' });
    expect(r.findings[0].hint).not.toContain('Benali');
  });

  it('catches a significant name part across particles', () => {
    const v = new TokenVault();
    v.tokenFor('PERSON', 'Pieter van der Berg');
    expect(leakCheck('Berg called back', v).ok).toBe(false);
    // ... but a lone particle is not a leak.
    expect(leakCheck('meet van at noon', v).ok).toBe(true);
  });

  it('catches reformatted numbers', () => {
    const v = new TokenVault();
    v.tokenFor('PHONE', '+212 661 23 45 67');
    expect(leakCheck('call 0661-234-567', v).ok).toBe(false);
  });

  it('catches structured identifiers the detector never saw, from any pack', () => {
    const r = leakCheck('Pay to MA64 0115 1900 0001 2345 6789 0123 please', undefined);
    expect(r.ok).toBe(false);
    expect(r.findings[0]).toMatchObject({ type: 'IBAN', reason: 'pattern' });
    // Even when the team disabled the MA pack, the pattern scan still uses every pack.
    const r2 = leakCheck('CIN BE 784512', undefined);
    expect(r2.ok).toBe(false);
    expect(r2.findings[0]).toMatchObject({ type: 'NATIONAL_ID', reason: 'pattern' });
  });

  it('catches custom terms', () => {
    expect(leakCheck('about Project Argan', undefined, { customTerms: ['Argan'] }).ok).toBe(false);
  });

  it('ignores the tokens themselves, including two-word types', () => {
    expect(leakCheck('[NATIONAL_ID_1] [BANK_ACCOUNT_1] [PHONE_12]', undefined).ok).toBe(true);
  });

  it('never lets allowValues cover structured identifiers', () => {
    expect(leakCheck('BE 784512', undefined, { allowValues: ['BE 784512'] }).ok).toBe(false);
  });

  it('sanitizePayload repairs a leaking payload', () => {
    const v = new TokenVault();
    v.tokenFor('PERSON', 'Youssef Benali');
    const s = sanitizePayload('Ask Youssef Benali (benali@x.ma) about CIN BE 784512', v);
    expect(s.check.ok).toBe(true);
    expect(s.payload).not.toMatch(/Benali|784512/i);
  });

  it('sanitizePayload replaces a reformatted phone together with its prefix', () => {
    const v = new TokenVault();
    v.tokenFor('PHONE', '+212 661 23 45 67');
    const s = sanitizePayload('call +212 (0)661-234-567 today', v);
    expect(s.payload).toBe('call [PHONE_1] today');
    expect(s.check.ok).toBe(true);
  });

  it('sanitizePayload never rewrites the inside of a token', () => {
    const v = new TokenVault();
    v.tokenFor('CARD', '4111 1111 1111 1111');
    v.tokenFor('CUSTOM', 'Card');
    const s = sanitizePayload('Use [CARD_1] for the Card team', v);
    expect(s.payload).toBe('Use [CARD_1] for the [CUSTOM_1] team');
    expect(s.check.ok).toBe(true);
  });

  it('sanitizePayload remediates values from a disabled locale pack', () => {
    const v = new TokenVault();
    const s = sanitizePayload('Transfer to RIB 011780000012345678901234', v);
    expect(s.check.ok).toBe(true);
    expect(s.remediated).toBeGreaterThan(0);
    expect(s.payload).toContain('[BANK_ACCOUNT_1]');
  });
});

describe('nanoMask parsing', () => {
  it('parses clean, fenced, prose-wrapped and trailing-comma JSON', () => {
    expect(parseNanoJson('[{"type":"PERSON","text":"Karim Tazi"}]')).toHaveLength(1);
    expect(parseNanoJson('```json\n[{"type":"HEALTH","text":"diabetes"},]\n```')).toHaveLength(1);
    expect(parseNanoJson('Sure! Here it is: [{"type":"ORG","text":"Argan Sud"}] Hope it helps')).toHaveLength(1);
    expect(parseNanoJson("[{'type':'PERSON','text':'Omar'}]")).toEqual([{ type: 'PERSON', text: 'Omar' }]);
  });

  it('parses object shapes and truncated output', () => {
    expect(parseNanoJson('{"entities":[{"label":"PERSON","value":"Omar"}]}')).toEqual([{ type: 'PERSON', text: 'Omar' }]);
    expect(parseNanoJson('{"PERSON":["Omar","Karim"]}')).toHaveLength(2);
    expect(parseNanoJson('[{"type":"PERSON","text":"Omar"},{"type":"HEALTH","text":"asth')).toEqual([
      { type: 'PERSON', text: 'Omar' },
    ]);
  });

  it('normalises model labels to entity types', () => {
    expect(NANO_TYPES).toContain('NATIONAL_ID');
    expect(NANO_TYPES).toContain('BANK_ACCOUNT');
    expect(NANO_TYPES).toContain('PASSPORT');
    for (const [raw, type] of [
      ['SSN', 'NATIONAL_ID'],
      ['national id', 'NATIONAL_ID'],
      ['Social Security Number', 'NATIONAL_ID'],
      ['NIR', 'NATIONAL_ID'],
      ['CIN', 'NATIONAL_ID'],
      ['passport_number', 'PASSPORT'],
      ['Bank-Account', 'BANK_ACCOUNT'],
      ['sort code', 'BANK_ACCOUNT'],
      ['RIB', 'BANK_ACCOUNT'],
      ['credit card', 'CARD'],
      ['DOB', 'DATE'],
      ['phone_number', 'PHONE'],
    ] as const) {
      expect(normalizeNanoType(raw), raw).toBe(type);
    }
    expect(normalizeNanoType('bogus')).toBe(null);
  });

  it('locates every occurrence, maps synonyms and drops hallucinations', () => {
    const text = 'Omar Chraibi met omar chraibi. Asthma.';
    const d = locateSpans(text, [
      { type: 'NAME', text: 'Omar Chraibi' },
      { type: 'MEDICAL', text: 'asthma' },
      { type: 'PERSON', text: 'Nobody Here' },
    ]);
    expect(d.map((x) => `${x.type}:${x.start}`)).toEqual(['PERSON:0', 'PERSON:17', 'HEALTH:31']);
  });

  it('locates new-type items from the model', () => {
    const d = locateSpans('SSN 219-09-9999, sort code 20-45-77', [
      { type: 'SSN', text: '219-09-9999' },
      { type: 'sort code', text: '20-45-77' },
    ]);
    expect(d.map((x) => `${x.type}:${x.text}`)).toEqual(['NATIONAL_ID:219-09-9999', 'BANK_ACCOUNT:20-45-77']);
  });

  it('nanoDetect uses the generate function and offsets chunks', async () => {
    const gen = async (p: string) => (p.includes('Salwa') ? '[{"type":"PERSON","text":"Salwa"}]' : '[]');
    const d = await nanoDetect('Hello Salwa', gen);
    expect(d[0]).toMatchObject({ type: 'PERSON', start: 6, end: 11, source: 'nano' });
  });
});

describe('router', () => {
  const base = { text: 'short text', nanoAvailable: true, online: true };
  it('runs simple tasks on-device', () => {
    expect(decideRoute({ ...base, task: 'Summarize in 3 bullet points' }).route).toBe('local');
    expect(decideRoute({ ...base, task: 'Translate into French' }).route).toBe('local');
  });
  it('sends heavy tasks to the cloud, masked', () => {
    const d = decideRoute({ ...base, task: 'Draft a formal reply' });
    expect(d.route).toBe('cloud');
    expect(d.reason).toMatch(/masked/);
  });
  it('turns on grounding for law / current facts', () => {
    const d = decideRoute({ ...base, task: 'List next steps under UK employment law' });
    expect(d).toMatchObject({ route: 'cloud', grounding: true });
  });
  it('sends long texts to the cloud', () => {
    expect(decideRoute({ ...base, text: 'x'.repeat(5000), task: 'Summarize' }).route).toBe('cloud');
  });
  it('uses the cloud (Basic) without Nano', () => {
    expect(decideRoute({ ...base, nanoAvailable: false, task: 'Summarize' }).reason).toMatch(/Basic/);
  });
  it('offline: Nano runs locally, otherwise outbox', () => {
    expect(decideRoute({ ...base, online: false, task: 'Draft a reply' }).route).toBe('local');
    expect(decideRoute({ ...base, online: false, nanoAvailable: false, task: 'x' }).route).toBe('outbox');
  });
  it('local_only policy blocks when Nano is missing', () => {
    expect(decideRoute({ ...base, nanoAvailable: false, mode: 'local_only', task: 'x' }).route).toBe('blocked');
  });
  it('classifies tasks', () => {
    expect(classifyTask('Summarize and compare').kind).toBe('simple');
    expect(classifyTask('Analyze the risks').kind).toBe('heavy');
  });
});

describe('pipeline — end to end on the sample cases', () => {
  /** Original values that must never appear in any payload sent to the cloud. */
  const NEEDLES: Record<string, string[]> = {
    clinic: [
      '219-09-9999', 'XJH-4471-2290', '(312) 555-0147', '555-0198', 'emily.carter.home@example.com',
      'Maple Avenue', 'Evanston', '60201', 'Carter', 'Mitchell', 'Whitfield', 'diabetes', 'metformin',
      '03/14/1985', '11/02/2026', '3B', 'Lakeside', 'Northshore', 'BlueRiver',
    ],
    hr: [
      'AB 12 34 56 C', '12 34 56', '07700 900123', '20-45-77', '41022389', 'oliver.bennett@example.net',
      'Cavendish', 'LS6 2HQ', 'Bennett', 'Hughes', '1,240', 'anxiety', 'fit note', '02/10/2026', 'Kirkstall',
    ],
    legal: [
      'van der Berg', 'Berg', 'Maria de la Cruz', 'Cruz', 'NL123456789B01', '1,250,000',
      'NL91 ABNA 0417 1643 00', '0417 1643 00', 'Costa Verde', '+31 6 1234 5678',
      'p.vanderberg@example.org', 'Project Falcon', '2026-CV-0418', '14 March 2026',
    ],
  };

  for (const sample of SAMPLE_CASES) {
    it(`${sample.id}: nothing sensitive reaches the cloud, answer is restored`, async () => {
      const analysis = await analyze(sample.text, sample.task, { customTerms: DEFAULT_CUSTOM_TERMS });
      expect(analysis.protectionLevel).toBe('basic');
      const masked = maskAnalysis(analysis);
      let sent = '';
      const out = await run(
        { analysis, masked, online: true, nanoAvailable: false, surface: 'web' },
        {
          cloudGenerate: async (payload) => {
            sent = payload;
            expect(leakCheck(payload, masked.vault).ok, 'cloud payload must pass leakCheck').toBe(true);
            return { text: `Reply drafted for ${masked.text.entities[0]?.token ?? ''}.` };
          },
        }
      );
      expect(out.decision.route).toBe('cloud');
      expect(out.leak.ok).toBe(true);
      expect(out.receipt?.piiSent).toBe(0);
      expect(out.receipt?.payloadSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(sent).toBe(out.payload);
      for (const needle of NEEDLES[sample.id] ?? []) {
        expect(sent.includes(needle), `${sample.id} leaked ${needle}`).toBe(false);
      }
      expect(out.answer).not.toMatch(/\[[A-Z]+(_[A-Z]+)*_\d+\]/);
    });
  }

  for (const sample of SAMPLE_CASES) {
    it(`${sample.id}: on-device crash, cloud failure and a retry never send an original value`, async () => {
      const analysis = await analyze(sample.text, sample.task, { customTerms: DEFAULT_CUSTOM_TERMS });
      const masked = maskAnalysis(analysis);
      const received: string[] = [];
      const deps = {
        localGenerate: async (): Promise<string> => {
          throw new Error('on-device model crashed');
        },
        cloudGenerate: async (payload: string) => {
          received.push(payload);
          if (received.length === 1) throw new Error('503 service unavailable');
          return { text: 'Done.' };
        },
      };
      const input = { analysis, masked, online: true, nanoAvailable: true, surface: 'web' as const };
      const first = await run({ ...input, forceRoute: 'local' }, deps);
      expect(first.decision.fallback).toBe(true);
      expect(first.error).toMatch(/503/);
      const retry = await run(input, deps);
      expect(retry.error).toBeUndefined();
      expect(retry.receipt?.route).toBe('cloud');
      expect(received).toHaveLength(2);
      const originals = masked.vault.values().map((v) => v.value);
      expect(originals.length).toBeGreaterThan(10);
      for (const payload of received) {
        expect(leakCheck(payload, masked.vault, { customTerms: DEFAULT_CUSTOM_TERMS }).ok).toBe(true);
        for (const value of originals) expect(payload.includes(value), `${sample.id} sent ${value}`).toBe(false);
      }
    });
  }

  it('UK HR sample masks the expected entities', () => {
    const hr = SAMPLE_CASES.find((s) => s.id === 'hr')!;
    const m = regexMask(hr.text, { customTerms: DEFAULT_CUSTOM_TERMS });
    const kinds = new Set(m.entities.map((e) => e.type));
    for (const k of ['PERSON', 'NATIONAL_ID', 'PHONE', 'MONEY', 'HEALTH', 'BANK_ACCOUNT', 'EMAIL', 'ADDRESS', 'ORG', 'DATE']) {
      expect(kinds.has(k as EntityType), k).toBe(true);
    }
    expect(m.maskedText).toContain('National Insurance number [NATIONAL_ID_1]');
  });

  it('merges Nano detections with rules (Full protection)', async () => {
    const nano = async () => '[{"type":"PERSON","text":"Salwa"},{"type":"ORG","text":"Atlas Freight"}]';
    const analysis = await analyze('Salwa from Atlas Freight called 0612345678', 'Summarize', { nanoGenerate: nano });
    expect(analysis.protectionLevel).toBe('full');
    const m = maskAnalysis(analysis);
    expect(m.text.maskedText).toBe('[PERSON_1] from [ORG_1] called [PHONE_1]');
  });

  it('falls back to Basic when Nano throws', async () => {
    const analysis = await analyze('Call 0612345678', 'x', {
      nanoGenerate: async () => {
        throw new Error('model not available');
      },
    });
    expect(analysis.protectionLevel).toBe('basic');
    expect(analysis.nanoError).toMatch(/not available/);
  });

  it('local route gives raw text to the on-device model only, never to the cloud', async () => {
    const analysis = await analyze('Youssef Benali CIN BE 784512', 'Summarize');
    const masked = maskAnalysis(analysis);
    let localPrompt = '';
    let cloudCalled = false;
    const out = await run(
      { analysis, masked, online: true, nanoAvailable: true, surface: 'web' },
      {
        localGenerate: async (p) => {
          localPrompt = p;
          return 'ok';
        },
        cloudGenerate: async () => {
          cloudCalled = true;
          return { text: '' };
        },
      }
    );
    expect(out.decision.route).toBe('local');
    expect(localPrompt).toContain('BE 784512');
    expect(cloudCalled).toBe(false);
    expect(out.receipt?.route).toBe('local');
  });

  it('on-device failure falls back to the cloud with the MASKED payload', async () => {
    const analysis = await analyze('Youssef Benali CIN BE 784512', 'Summarize');
    const masked = maskAnalysis(analysis);
    let sent = '';
    const out = await run(
      { analysis, masked, online: true, nanoAvailable: true, surface: 'web' },
      {
        localGenerate: async () => {
          throw new Error('boom');
        },
        cloudGenerate: async (p) => {
          sent = p;
          expect(leakCheck(p, masked.vault).ok).toBe(true);
          return { text: '[PERSON_1] summary' };
        },
      }
    );
    expect(out.decision).toMatchObject({ route: 'cloud', fallback: true });
    expect(sent).not.toContain('784512');
    expect(sent).not.toContain('Benali');
    expect(out.answer).toBe('Youssef Benali summary');
  });

  it('even when the cloud call throws, it only ever saw a clean payload', async () => {
    const analysis = await analyze('Emily Carter, SSN 219-09-9999', 'Summarize this note');
    const masked = maskAnalysis(analysis);
    let sent = '';
    const out = await run(
      { analysis, masked, online: true, nanoAvailable: false, surface: 'web' },
      {
        cloudGenerate: async (p) => {
          sent = p;
          expect(leakCheck(p, masked.vault).ok).toBe(true);
          throw new Error('quota exceeded');
        },
      }
    );
    expect(out.error).toMatch(/quota exceeded/);
    expect(sent).not.toContain('219-09-9999');
    expect(sent).not.toContain('Carter');
  });

  it('values the user un-masks are sent, structured ones never', async () => {
    const analysis = await analyze('Karim Tazi, CIN BE 784512', 'Summarize');
    const masked = maskAnalysis(analysis, ['Karim Tazi', 'BE 784512']);
    expect(masked.text.maskedText).toBe('Karim Tazi, CIN [NATIONAL_ID_1]');
  });

  it('detection with a disabled pack still cannot leak: sanitize remediates', async () => {
    const analysis = await analyze('CIN BE 784512', 'Summarize', { locales: [] });
    expect(analysis.textDetections).toHaveLength(0);
    const masked = maskAnalysis(analysis);
    const out = await run(
      { analysis, masked, online: true, nanoAvailable: false, surface: 'web' },
      { cloudGenerate: async () => ({ text: 'done' }) }
    );
    expect(out.remediated).toBeGreaterThan(0);
    expect(out.payload).toContain('[NATIONAL_ID_1]');
    expect(out.payload).not.toContain('784512');
    expect(out.leak.ok).toBe(true);
  });

  it('offline without Nano queues a masked outbox item, flushed later', async () => {
    const analysis = await analyze('Youssef Benali, 0612345678', 'Draft a reply');
    const masked = maskAnalysis(analysis);
    const out = await run({ analysis, masked, online: false, nanoAvailable: false, surface: 'web' }, {
      cloudGenerate: async () => {
        throw new Error('should not be called');
      },
    });
    expect(out.decision.route).toBe('outbox');
    expect(out.outboxItem?.payload).not.toContain('Benali');
    const store = new MemoryOutboxStore();
    await store.put(out.outboxItem!);
    const flushed = await flushOutbox(store, async () => ({ text: 'done for [PERSON_1]' }));
    expect(flushed[0].result?.text).toBe('done for [PERSON_1]');
    expect(await store.getAll()).toHaveLength(0);
  });

  it('a queued outbox item that fails to send is kept, re-checked and sent clean later', async () => {
    const legal = SAMPLE_CASES.find((s) => s.id === 'legal')!;
    const analysis = await analyze(legal.text, legal.task, { customTerms: DEFAULT_CUSTOM_TERMS });
    const masked = maskAnalysis(analysis);
    const out = await run({ analysis, masked, online: false, nanoAvailable: false, surface: 'web' }, {
      cloudGenerate: async () => {
        throw new Error('offline: must not be called');
      },
    });
    expect(out.decision.route).toBe('outbox');
    const store = new MemoryOutboxStore();
    await store.put(out.outboxItem!);
    const sent: string[] = [];
    const send = async (payload: string) => {
      sent.push(payload);
      if (sent.length === 1) throw new Error('network error');
      return { text: 'ok' };
    };
    const first = await flushOutbox(store, send, { customTerms: DEFAULT_CUSTOM_TERMS });
    expect(first[0].error).toMatch(/network/);
    expect(await store.getAll()).toHaveLength(1);
    const second = await flushOutbox(store, send, { customTerms: DEFAULT_CUSTOM_TERMS });
    expect(second[0].result?.text).toBe('ok');
    expect(await store.getAll()).toHaveLength(0);
    expect(sent).toHaveLength(2);
    for (const payload of sent) {
      expect(leakCheck(payload, masked.vault, { customTerms: DEFAULT_CUSTOM_TERMS }).ok).toBe(true);
      expect(payload).not.toContain('van der Berg');
    }
  });

  it('a tampered outbox item holding raw data is never sent', async () => {
    const store = new MemoryOutboxStore();
    await store.put({
      id: 'ob_tampered',
      createdAt: 1,
      payload: 'Pay NL91 ABNA 0417 1643 00, call +44 7700 900123',
      grounding: false,
      cloudModel: 'cloud',
      payloadSha256: '0'.repeat(64),
      entityCounts: {},
      protectionLevel: 'basic',
      surface: 'web',
    });
    let called = false;
    const res = await flushOutbox(store, async () => {
      called = true;
      return { text: '' };
    });
    expect(called).toBe(false);
    expect(res[0].error).toBe('leak-check-failed');
    expect(await store.getAll()).toHaveLength(1);
  });

  it('buildMask propagates detected names to every occurrence', () => {
    const v = new TokenVault();
    const text = 'Salwa Idrissi wrote. Idrissi again. Salwa too.';
    const m = buildMask(text, [{ type: 'PERSON', start: 0, end: 13, text: 'Salwa Idrissi', source: 'nano' }], v);
    expect(m.maskedText).toBe('[PERSON_1] wrote. [PERSON_1] again. [PERSON_1] too.');
  });

  it('buildMask propagates name parts across particles', () => {
    const v = new TokenVault();
    const text = 'Pieter van der Berg wrote. Berg again. Pieter too.';
    const m = buildMask(text, [{ type: 'PERSON', start: 0, end: 19, text: 'Pieter van der Berg', source: 'nano' }], v);
    expect(m.maskedText).toBe('[PERSON_1] wrote. [PERSON_1] again. [PERSON_1] too.');
  });
});
