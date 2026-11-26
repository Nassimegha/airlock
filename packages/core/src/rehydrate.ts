// Restores tokens with their real values, locally. Tolerant to the ways models rewrite tokens:
// [PERSON_1], PERSON_1, [PERSON 1], [person_1], \[PERSON_1\], 【PERSON_1】, (PERSON_1),
// and for two-word types [NATIONAL_ID_1], NATIONAL_ID_1, [national id 1], [BANK-ACCOUNT-2]...
// In fake mode an optional FakeMapper also maps fake identities back to their originals.
import type { TokenVault } from './tokenVault';
import { TOKEN_TYPE_PATTERN } from './tokenVault';
import type { FakeMapper } from './seal/fakeIdentity';

const TOKEN_RE = new RegExp(
  `(?:(\\\\?[\\[【(])\\s*)?\\b(${TOKEN_TYPE_PATTERN})[ _-]?(\\d+)\\b(?:\\s*(\\\\?[\\]】)]))?`,
  'gi'
);

export interface RehydrateResult {
  text: string;
  restored: number;
  /** Token-like strings with no vault entry (left untouched). */
  unknown: string[];
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Maps fake identities back to their originals, longest fakes first so overlapping fakes
 * ("Example 100" inside "Example 100 (1)") resolve to the longest match. Case-insensitive:
 * the cloud may echo a fake with different casing.
 */
function restoreFakes(text: string, mapper: FakeMapper): { text: string; restored: number } {
  let restored = 0;
  let out = text;
  const fakes = [...mapper.list()].sort((a, b) => b.length - a.length);
  for (const fake of fakes) {
    const original = mapper.fromFake(fake);
    if (!original) continue;
    const re = new RegExp(escapeRe(fake), 'gi');
    out = out.replace(re, () => {
      restored++;
      return original.value;
    });
  }
  return { text: out, restored };
}

export function rehydrateDetailed(maskedText: string, vault: TokenVault, fakes?: FakeMapper): RehydrateResult {
  let restored = 0;
  const unknown: string[] = [];
  const tokenRestored = maskedText.replace(
    TOKEN_RE,
    (match: string, open: string | undefined, type: string, n: string, close: string | undefined) => {
      // A bare word like "person 1" in normal prose is only a token if it is upper case or bracketed.
      if (!open && !close && type !== type.toUpperCase()) return match;
      const entry = vault.get(`${type}_${n}`);
      if (!entry) {
        unknown.push(match);
        return match;
      }
      restored++;
      // Square brackets belong to the token; round brackets belong to the sentence and are kept.
      const lead = open?.endsWith('(') ? '(' : '';
      const trail = close?.endsWith(')') ? ')' : '';
      return `${lead}${entry.value}${trail}`;
    }
  );
  if (!fakes) return { text: tokenRestored, restored, unknown };
  // Fake pass runs after the token pass: a sanitized fake-mode payload may carry both.
  const { text, restored: fakeRestored } = restoreFakes(tokenRestored, fakes);
  return { text, restored: restored + fakeRestored, unknown };
}

export function rehydrate(maskedText: string, vault: TokenVault, fakes?: FakeMapper): string {
  return rehydrateDetailed(maskedText, vault, fakes).text;
}
