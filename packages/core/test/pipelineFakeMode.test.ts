import { describe, it, expect } from 'vitest';
import {
  analyze,
  buildCloudPrompt,
  FakeMapper,
  leakCheck,
  maskAnalysis,
  rehydrate,
  rehydrateDetailed,
  run,
  TokenVault,
} from '../src/index';

const TEXT = 'Emily Carter can be reached at (312) 555-0147 or emily.carter.home@example.com.';
const TASK = 'Draft a formal reply';

describe('pipeline fake mode — mask', () => {
  it('seals text with fakes while entities keep token, original and fake', async () => {
    const mapper = new FakeMapper();
    const analysis = await analyze(TEXT, TASK);
    const masked = maskAnalysis(analysis, [], new TokenVault(), {
      sealMode: 'fakes',
      fakes: mapper,
      fakeLocale: 'US',
    });

    expect(masked.sealMode).toBe('fakes');
    expect(masked.fakes).toBe(mapper);
    expect(masked.text.sealMode).toBe('fakes');
    expect(masked.text.entities.length).toBeGreaterThan(0);
    for (const e of masked.text.entities) {
      expect(e.token).toMatch(/^\[[A-Z]+(_[A-Z]+)*_\d+\]$/);
      expect(e.fake).toBeDefined();
      expect(e.fake).not.toBe(e.text);
      expect(masked.text.maskedText).toContain(e.fake as string);
    }
    // The masked text carries fakes, not tokens and not originals.
    expect(masked.text.maskedText).not.toMatch(/\[[A-Z]+(_[A-Z]+)*_\d+\]/);
    for (const v of masked.vault.values()) {
      expect(masked.text.maskedText).not.toContain(v.value);
    }
    // The vault still holds the originals, so the leak check guards the same values.
    const stored = masked.vault.values().map((v) => v.value);
    expect(stored).toContain('Emily Carter');
    expect(stored).toContain('(312) 555-0147');
    expect(stored).toContain('emily.carter.home@example.com');
  });

  it('flows from analyze options into maskAnalysis without explicit mask options', async () => {
    const mapper = new FakeMapper();
    const analysis = await analyze(TEXT, TASK, { sealMode: 'fakes', fakes: mapper, fakeLocale: 'US' });
    const masked = maskAnalysis(analysis);

    expect(masked.sealMode).toBe('fakes');
    expect(masked.fakes).toBe(mapper);
    expect(masked.text.maskedText).toContain(mapper.list()[0]);
    expect(masked.text.maskedText).not.toMatch(/\[[A-Z]+(_[A-Z]+)*_\d+\]/);
  });
});

describe('pipeline fake mode — run round-trip', () => {
  it('payload carries fakes with zero originals, leak passes, answer is restored', async () => {
    const mapper = new FakeMapper();
    const analysis = await analyze(TEXT, TASK, { sealMode: 'fakes', fakes: mapper, fakeLocale: 'US' });
    const masked = maskAnalysis(analysis);
    const originals = masked.vault.values().map((v) => v.value);
    expect(originals.length).toBeGreaterThan(0);
    const fakes = [...mapper.list()];
    expect(fakes.length).toBeGreaterThan(0);

    let sent = '';
    const out = await run(
      { analysis, masked, online: true, nanoAvailable: false, surface: 'web' },
      {
        cloudGenerate: async (payload) => {
          sent = payload;
          for (const f of fakes) expect(payload).toContain(f);
          for (const v of originals) expect(payload, `payload leaked ${v}`).not.toContain(v);
          expect(payload).not.toMatch(/\[[A-Z]+(_[A-Z]+)*_\d+\]/);
          expect(leakCheck(payload, masked.vault, { fakes: mapper }).ok).toBe(true);
          return { text: `Reply for ${fakes.join(', ')}: all confirmed.` };
        },
      }
    );

    expect(out.decision.route).toBe('cloud');
    expect(out.leak.ok).toBe(true);
    expect(out.receipt?.piiSent).toBe(0);
    expect(sent).toBe(out.payload);
    for (const v of originals) expect(out.answer).toContain(v);
    for (const f of fakes) expect(out.answer).not.toContain(f);
  });

  it('uses the fake cloud prompt without token instructions', () => {
    const fakePrompt = buildCloudPrompt('Do it', 'Hello Sarah Mitchell');
    expect(fakePrompt).toContain('[PERSON_1]');
    const fakesPrompt = buildCloudPrompt('Do it', 'Hello Sarah Mitchell', 'fakes');
    expect(fakesPrompt).toContain('stand-ins');
    expect(fakesPrompt).not.toContain('[PERSON_1]');
  });
});

describe('pipeline token mode unchanged', () => {
  it('defaults to tokens with no fakes attached', async () => {
    const analysis = await analyze(TEXT, TASK);
    const masked = maskAnalysis(analysis);

    expect(masked.sealMode).toBe('tokens');
    expect(masked.fakes).toBeUndefined();
    expect(masked.text.maskedText).toBe('[PERSON_1] can be reached at [PHONE_1] or [EMAIL_1].');
    for (const e of masked.text.entities) expect(e.fake).toBeUndefined();
  });

  it('token round-trip restores the answer as before', async () => {
    const analysis = await analyze(TEXT, TASK);
    const masked = maskAnalysis(analysis);
    const out = await run(
      { analysis, masked, online: true, nanoAvailable: false, surface: 'web' },
      { cloudGenerate: async () => ({ text: 'Reply for [PERSON_1] at [PHONE_1].' }) }
    );

    expect(out.decision.route).toBe('cloud');
    expect(out.leak.ok).toBe(true);
    expect(out.answer).toBe('Reply for Emily Carter at (312) 555-0147.');
  });
});

describe('rehydrate with fakes', () => {
  it('maps faked answers back, tolerates case changes, leaves fakes without a mapper', () => {
    const vault = new TokenVault();
    vault.tokenFor('PERSON', 'Emily Carter');
    const mapper = new FakeMapper();
    const fake = mapper.toFake('PERSON', 'Emily Carter', 'US');

    expect(rehydrate(`Hello ${fake}, meet [PERSON_1].`, vault, mapper)).toBe(
      'Hello Emily Carter, meet Emily Carter.'
    );
    expect(rehydrate(`Hello ${fake.toUpperCase()}!`, vault, mapper)).toBe('Hello Emily Carter!');
    expect(rehydrate(`Hello ${fake}.`, vault)).toBe(`Hello ${fake}.`);
  });

  it('restores every fake in a multi-entity answer and counts them', () => {
    const vault = new TokenVault();
    vault.tokenFor('PERSON', 'Emily Carter');
    vault.tokenFor('EMAIL', 'emily.carter.home@example.com');
    const mapper = new FakeMapper();
    const person = mapper.toFake('PERSON', 'Emily Carter', 'US');
    const email = mapper.toFake('EMAIL', 'emily.carter.home@example.com', 'US');

    const r = rehydrateDetailed(`Contact ${person} at ${email} or [PERSON_1].`, vault, mapper);
    expect(r.text).toBe(
      'Contact Emily Carter at emily.carter.home@example.com or Emily Carter.'
    );
    expect(r.restored).toBe(3);
    expect(r.unknown).toEqual([]);
  });
});
