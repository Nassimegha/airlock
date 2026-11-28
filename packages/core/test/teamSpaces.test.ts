// Team spaces: invite codes, join validation and policy round-trip.
// Runs against a fake in-memory store: no Firestore emulator on this machine.
import { describe, it, expect } from 'vitest';
import {
  INVITE_ALPHABET,
  INVITE_CODE_LENGTH,
  JoinTeamError,
  generateInviteCode,
  isInviteCodeShape,
  normalizeInviteCode,
  normalizeMaskingMode,
  normalizePolicyPatch,
  normalizeScoreThreshold,
  resolveScoreThreshold,
  resolveSealMode,
  validateInviteJoin,
  validateInviteOptions,
  type PolicyPatch,
  type TeamInvite,
} from '../src/index';

const NOW = 1_700_000_000_000;

const invite = (over: Partial<TeamInvite> = {}): TeamInvite => ({
  code: 'KQ7M2ZX4TA',
  teamId: 'team-1',
  createdBy: 'uid-creator',
  createdAt: NOW - 1000,
  expiresAt: NOW + 86_400_000,
  maxUses: 5,
  uses: 0,
  revoked: false,
  ...over,
});

describe('generateInviteCode', () => {
  it('makes 10-char codes from the unambiguous alphabet', () => {
    for (let i = 0; i < 50; i++) {
      const code = generateInviteCode();
      expect(code).toHaveLength(INVITE_CODE_LENGTH);
      for (const ch of code) expect(INVITE_ALPHABET).toContain(ch);
      expect(code).not.toMatch(/[01OI]/);
    }
  });

  it('makes unique codes', () => {
    const codes = new Set(Array.from({ length: 1000 }, () => generateInviteCode()));
    expect(codes.size).toBe(1000);
  });

  it('is deterministic with an injected byte source', () => {
    let n = 0;
    const code = generateInviteCode(() => n++);
    expect(code).toHaveLength(INVITE_CODE_LENGTH);
    expect(code).toBe(generateInviteCode((() => { let m = 0; return () => m++; })()));
  });
});

describe('invite code normalization', () => {
  it('trims, uppercases and strips inner whitespace', () => {
    expect(normalizeInviteCode('  kq7m 2zx4ta\n')).toBe('KQ7M2ZX4TA');
  });

  it('checks the code shape', () => {
    expect(isInviteCodeShape('KQ7M2ZX4TA')).toBe(true);
    expect(isInviteCodeShape('kq7m2zx4ta')).toBe(true);
    expect(isInviteCodeShape('KQ7M2ZX4T')).toBe(false);
    expect(isInviteCodeShape('KQ7M2ZX4TA!')).toBe(false);
    expect(isInviteCodeShape('KQ7M2ZX4TO')).toBe(false); // O is not in the alphabet
  });
});

describe('validateInviteOptions', () => {
  it('accepts values inside the bounds', () => {
    expect(validateInviteOptions({ maxUses: 1, daysValid: 1 })).toEqual({ maxUses: 1, daysValid: 1 });
    expect(validateInviteOptions({ maxUses: 50, daysValid: 30 })).toEqual({ maxUses: 50, daysValid: 30 });
    // Fractional uses are floored so the stored value stays an int (rules require it).
    expect(validateInviteOptions({ maxUses: 2.9, daysValid: 7 })).toEqual({ maxUses: 2, daysValid: 7 });
  });

  it('rejects out-of-range options with an English message', () => {
    for (const opts of [
      { maxUses: 0, daysValid: 7 },
      { maxUses: 51, daysValid: 7 },
      { maxUses: 5, daysValid: 0 },
      { maxUses: 5, daysValid: 31 },
    ]) {
      expect(() => validateInviteOptions(opts)).toThrowError(/must be between/);
    }
  });
});

describe('validateInviteJoin', () => {
  it('accepts a live invite for a non-member', () => {
    const inv = invite();
    expect(validateInviteJoin(inv, ['uid-other'], 'uid-new', NOW)).toBe(inv);
  });

  it('throws invalid-code for a missing invite', () => {
    try {
      validateInviteJoin(null, [], 'uid-new', NOW);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(JoinTeamError);
      expect((err as JoinTeamError).code).toBe('invalid-code');
    }
  });

  it('throws revoked before checking expiry or uses', () => {
    const err = joinError(invite({ revoked: true, uses: 99 }));
    expect(err).toBe('revoked');
  });

  it('throws expired for a past expiry', () => {
    expect(joinError(invite({ expiresAt: NOW }))).toBe('expired');
    expect(joinError(invite({ expiresAt: NOW - 1 }))).toBe('expired');
    expect(joinError(invite({ expiresAt: NOW + 1 }))).toBeNull();
  });

  it('throws exhausted when uses reached maxUses', () => {
    expect(joinError(invite({ uses: 5, maxUses: 5 }))).toBe('exhausted');
    expect(joinError(invite({ uses: 4, maxUses: 5 }))).toBeNull();
  });

  it('throws already-member for a current member', () => {
    try {
      validateInviteJoin(invite(), ['uid-new'], 'uid-new', NOW);
      expect.unreachable();
    } catch (err) {
      expect((err as JoinTeamError).code).toBe('already-member');
    }
  });

  function joinError(inv: TeamInvite): string | null {
    try {
      validateInviteJoin(inv, [], 'uid-new', NOW);
      return null;
    } catch (err) {
      return (err as JoinTeamError).code;
    }
  }
});

describe('policy patch normalization', () => {
  const patch: PolicyPatch = {
    customTerms: ['  Falcon ', '', 'falcon'],
    entityTypes: ['PERSON'],
    locales: ['MA'],
    scoreThreshold: 45,
    maskingMode: 'fakes',
  };

  it('trims terms, drops empties and caps at 200', () => {
    const p = normalizePolicyPatch({ ...patch, customTerms: [' a ', '', ...Array(300).fill('x')] });
    expect(p.customTerms[0]).toBe('a');
    expect(p.customTerms).toHaveLength(200);
  });

  it('clamps the threshold to a whole 0-100 number', () => {
    expect(normalizeScoreThreshold(45.6)).toBe(46);
    expect(normalizeScoreThreshold(-5)).toBe(0);
    expect(normalizeScoreThreshold(500)).toBe(100);
    expect(normalizeScoreThreshold(undefined)).toBeUndefined();
    expect(normalizeScoreThreshold(Number.NaN)).toBeUndefined();
  });

  it('keeps only valid masking modes', () => {
    expect(normalizeMaskingMode('tokens')).toBe('tokens');
    expect(normalizeMaskingMode('fakes')).toBe('fakes');
    expect(normalizeMaskingMode('emoji')).toBeUndefined();
    expect(normalizeMaskingMode(undefined)).toBeUndefined();
  });

  it('omits optional fields so the stored values are kept', () => {
    const p = normalizePolicyPatch({ customTerms: [], entityTypes: [] });
    expect(p).not.toHaveProperty('locales');
    expect(p).not.toHaveProperty('scoreThreshold');
    expect(p).not.toHaveProperty('maskingMode');
  });
});

describe('policy round-trip against a fake store', () => {
  // Same merge semantics as savePolicy's setDoc(..., { merge: true }): omitted
  // optionals keep the stored value, everything else overwrites.
  class FakePolicyStore {
    private doc: Record<string, unknown> = {};
    save(patch: PolicyPatch): void {
      const p = normalizePolicyPatch(patch);
      this.doc = {
        ...this.doc,
        name: 'Default policy',
        customTerms: p.customTerms,
        entityTypes: p.entityTypes,
        ...(p.locales ? { locales: p.locales } : {}),
        ...(p.scoreThreshold !== undefined ? { scoreThreshold: p.scoreThreshold } : {}),
        ...(p.maskingMode ? { maskingMode: p.maskingMode } : {}),
      };
    }
    read(): Record<string, unknown> {
      return { ...this.doc };
    }
  }

  it('round-trips the new policy fields', () => {
    const store = new FakePolicyStore();
    store.save({
      customTerms: ['Falcon'],
      entityTypes: ['PERSON', 'EMAIL'],
      locales: ['MA', 'FR'],
      scoreThreshold: 70,
      maskingMode: 'fakes',
    });
    expect(store.read()).toMatchObject({
      customTerms: ['Falcon'],
      entityTypes: ['PERSON', 'EMAIL'],
      locales: ['FR', 'MA'], // normalizeLocales stores packs in canonical order
      scoreThreshold: 70,
      maskingMode: 'fakes',
    });
  });

  it('keeps stored optionals when a later save omits them', () => {
    const store = new FakePolicyStore();
    store.save({ customTerms: [], entityTypes: [], locales: ['MA'], scoreThreshold: 70, maskingMode: 'fakes' });
    store.save({ customTerms: ['Falcon'], entityTypes: ['PERSON'] });
    expect(store.read()).toMatchObject({
      customTerms: ['Falcon'],
      entityTypes: ['PERSON'],
      locales: ['MA'],
      scoreThreshold: 70,
      maskingMode: 'fakes',
    });
  });

  it('stores the clamped threshold and drops an invalid mode', () => {
    const store = new FakePolicyStore();
    store.save({ customTerms: [], entityTypes: [], scoreThreshold: 250, maskingMode: 'bogus' as never });
    expect(store.read().scoreThreshold).toBe(100);
    expect(store.read()).not.toHaveProperty('maskingMode');
  });
});

describe('policy defaults resolution', () => {
  it('prefers team policy over Remote Config over tokens', () => {
    expect(resolveSealMode('fakes', 'tokens')).toBe('fakes');
    expect(resolveSealMode('tokens', 'fakes')).toBe('tokens');
    expect(resolveSealMode(undefined, 'fakes')).toBe('fakes');
    expect(resolveSealMode(undefined, undefined)).toBe('tokens');
  });

  it('never lets garbage enable fakes', () => {
    expect(resolveSealMode('bogus', 'also-bogus')).toBe('tokens');
    expect(resolveSealMode(null, 0)).toBe('tokens');
  });

  it('prefers team policy threshold over the fallback', () => {
    expect(resolveScoreThreshold(70)).toBe(70);
    expect(resolveScoreThreshold(undefined)).toBe(50);
    expect(resolveScoreThreshold(undefined, 80)).toBe(80);
    expect(resolveScoreThreshold(250)).toBe(100);
    expect(resolveScoreThreshold('bogus')).toBe(50);
  });
});
