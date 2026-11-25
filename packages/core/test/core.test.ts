import { describe, it, expect } from 'vitest';
import {
  detectRegex,
  regexMask,
  resolveOverlaps,
  TokenVault,
  rehydrate,
  rehydrateDetailed,
  leakCheck,
  parseNanoJson,
  locateSpans,
  nanoDetect,
  decideRoute,
  classifyTask,
  analyze,
  maskAnalysis,
  run,
  sanitizePayload,
  buildMask,
  flushOutbox,
  MemoryOutboxStore,
  SAMPLE_CASES,
  type Detection,
} from '../src/index';

const types = (text: string, opts = {}) => detectRegex(text, opts).map((d) => `${d.type}:${d.text}`);

describe('regexMask — Moroccan and international patterns', () => {
  it('detects a Moroccan CIN with and without space', () => {
    expect(types('CIN BE 784512 and AB123456')).toEqual(['CIN:BE 784512', 'CIN:AB123456']);
  });

  it('detects a 24-digit RIB with separators', () => {
    expect(types('RIB 011 780 0000123456789012 34 ok')).toContain('RIB:011 780 0000123456789012 34');
  });

  it('does not take 23 or 25 digit runs as RIB', () => {
    expect(types('n 01178000001234567890123').some((t) => t.startsWith('RIB'))).toBe(false);
    expect(types('n 0117800000123456789012345').some((t) => t.startsWith('RIB'))).toBe(false);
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

  it('detects international phones and emails', () => {
    const t = types('Reach +33 6 12 34 56 78 or jane.doe+hr@example.co.uk');
    expect(t).toContain('PHONE:+33 6 12 34 56 78');
    expect(t).toContain('EMAIL:jane.doe+hr@example.co.uk');
  });

  it('detects money in MAD / DH / EUR', () => {
    const t = types('Pay 4 800 MAD, 1 250 000 DH and €300 but not 2026.');
    expect(t).toContain('MONEY:4 800 MAD');
    expect(t).toContain('MONEY:1 250 000 DH');
    expect(t).toContain('MONEY:€300');
    expect(t.some((x) => x.includes('2026'))).toBe(false);
  });

  it('detects health terms and "treated for X"', () => {
    const t = types('After his diabetes diagnosis he took sick leave. She was treated for hypertension since 2021.');
    expect(t).toContain('HEALTH:diabetes');
    expect(t).toContain('HEALTH:sick leave');
    expect(t).toContain('HEALTH:hypertension');
  });

  it('detects people by title, first name list and cue words', () => {
    const t = types('Mr Benali met Youssef El Amrani and patient Salwa Tazi with Dr Laila Bennani.');
    expect(t).toContain('PERSON:Benali');
    expect(t).toContain('PERSON:Youssef El Amrani');
    expect(t).toContain('PERSON:Salwa Tazi');
    expect(t).toContain('PERSON:Laila Bennani');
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

  it('masks team custom terms, case-insensitive, and swallows the code after "n°"', () => {
    const t = types('Project ARGAN and dossier n° 77/B2 for argan', { customTerms: ['Argan', 'Dossier n°'] });
    expect(t).toContain('CUSTOM:ARGAN');
    expect(t).toContain('CUSTOM:argan');
    expect(t).toContain('CUSTOM:dossier n° 77/B2');
  });

  it('respects the entity type filter', () => {
    expect(types('Call 0612345678 or a@b.co', { types: ['EMAIL'] })).toEqual(['EMAIL:a@b.co']);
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
    expect(v.tokenFor('CIN', 'be784512')).toBe('[CIN_1]');
    expect(v.tokenFor('CIN', 'BE 784512')).toBe('[CIN_1]');
  });

  it('merges name aliases: "Benali" and "Mr Benali" reuse "Youssef Benali"', () => {
    const m = regexMask('Youssef Benali called. Later Mr Benali said Benali agrees.');
    expect(m.maskedText).toBe('[PERSON_1] called. Later Mr [PERSON_1] said [PERSON_1] agrees.');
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
});

describe('rehydrate', () => {
  const v = new TokenVault();
  v.tokenFor('PERSON', 'Youssef Benali');
  v.tokenFor('PHONE', '+212 661 23 45 67');

  it('restores bracketed, bare, spaced, lowercase-bracketed and escaped variants', () => {
    expect(rehydrate('Dear [PERSON_1], call PERSON_1 at [PHONE 1].', v)).toBe(
      'Dear Youssef Benali, call Youssef Benali at +212 661 23 45 67.'
    );
    expect(rehydrate('Hi [person_1] / \\[PERSON_1\\] / 【PERSON_1】', v)).toBe(
      'Hi Youssef Benali / Youssef Benali / Youssef Benali'
    );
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

  it('catches reformatted numbers', () => {
    const v = new TokenVault();
    v.tokenFor('PHONE', '+212 661 23 45 67');
    expect(leakCheck('call 0661-234-567', v).ok).toBe(false);
  });

  it('catches structured identifiers the detector never saw', () => {
    const r = leakCheck('Pay to MA64 0115 1900 0001 2345 6789 0123 please', undefined);
    expect(r.ok).toBe(false);
    expect(r.findings[0]).toMatchObject({ type: 'IBAN', reason: 'pattern' });
  });

  it('catches custom terms', () => {
    expect(leakCheck('about Project Argan', undefined, { customTerms: ['Argan'] }).ok).toBe(false);
  });

  it('ignores the tokens themselves', () => {
    expect(leakCheck('[CIN_1] [PHONE_12] [IBAN_1]', undefined).ok).toBe(true);
  });

  it('sanitizePayload repairs a leaking payload', () => {
    const v = new TokenVault();
    v.tokenFor('PERSON', 'Youssef Benali');
    const s = sanitizePayload('Ask Youssef Benali (benali@x.ma) about CIN BE 784512', v);
    expect(s.check.ok).toBe(true);
    expect(s.payload).not.toMatch(/Benali|784512/i);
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

  it('locates every occurrence, maps synonyms and drops hallucinations', () => {
    const text = 'Omar Chraibi met omar chraibi. Asthma.';
    const d = locateSpans(text, [
      { type: 'NAME', text: 'Omar Chraibi' },
      { type: 'MEDICAL', text: 'asthma' },
      { type: 'PERSON', text: 'Nobody Here' },
    ]);
    expect(d.map((x) => `${x.type}:${x.start}`)).toEqual(['PERSON:0', 'PERSON:17', 'HEALTH:31']);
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
    const d = decideRoute({ ...base, task: 'List next steps under the Moroccan Labour Code' });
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
  for (const sample of SAMPLE_CASES) {
    it(`${sample.id}: nothing sensitive reaches the cloud, answer is restored`, async () => {
      const analysis = await analyze(sample.text, sample.task, { customTerms: ['Dossier n°', 'Benali'] });
      expect(analysis.protectionLevel).toBe('basic');
      const masked = maskAnalysis(analysis);
      let sent = '';
      const out = await run(
        { analysis, masked, online: true, nanoAvailable: false, surface: 'web' },
        {
          cloudGenerate: async (payload) => {
            sent = payload;
            return { text: `Reply drafted for ${masked.text.entities[0]?.token ?? ''}.` };
          },
        }
      );
      expect(out.decision.route).toBe('cloud');
      expect(out.leak.ok).toBe(true);
      expect(out.receipt?.piiSent).toBe(0);
      expect(out.receipt?.payloadSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(sent).toBe(out.payload);
      // Every structured identifier and every name from the sample is gone from the payload.
      for (const needle of ['784512', 'AB123456', '0123456789012', '661 23 45 67', '12 34 56 78', '@', 'Benali', 'Tazi', 'Chraibi', 'Ouazzani', 'Bennani', '123456789']) {
        expect(sent.includes(needle), `${sample.id} leaked ${needle}`).toBe(false);
      }
      expect(out.answer).not.toMatch(/\[[A-Z]+_\d+\]/);
    });
  }

  it('HR sample masks the expected entities', () => {
    const m = regexMask(SAMPLE_CASES[0].text, { customTerms: ['Benali'] });
    const kinds = new Set(m.entities.map((e) => e.type));
    for (const k of ['PERSON', 'CIN', 'PHONE', 'MONEY', 'HEALTH', 'RIB', 'EMAIL', 'ADDRESS', 'ORG']) {
      expect(kinds.has(k as any), k).toBe(true);
    }
    expect(m.maskedText).toContain('[PERSON_1], CIN [CIN_1]');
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
          return { text: '[PERSON_1] summary' };
        },
      }
    );
    expect(out.decision).toMatchObject({ route: 'cloud', fallback: true });
    expect(sent).not.toContain('784512');
    expect(sent).not.toContain('Benali');
    expect(out.answer).toBe('Youssef Benali summary');
  });

  it('values the user un-masks are sent, structured ones never', async () => {
    const analysis = await analyze('Karim Tazi, CIN BE 784512', 'Summarize');
    const masked = maskAnalysis(analysis, ['Karim Tazi', 'BE 784512']);
    expect(masked.text.maskedText).toBe('Karim Tazi, CIN [CIN_1]');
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

  it('buildMask propagates detected names to every occurrence', () => {
    const v = new TokenVault();
    const text = 'Salwa Idrissi wrote. Idrissi again. Salwa too.';
    const m = buildMask(text, [{ type: 'PERSON', start: 0, end: 13, text: 'Salwa Idrissi', source: 'nano' }], v);
    expect(m.maskedText).toBe('[PERSON_1] wrote. [PERSON_1] again. [PERSON_1] too.');
  });
});
