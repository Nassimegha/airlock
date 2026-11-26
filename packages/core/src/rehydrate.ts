// Restores tokens with their real values, locally. Tolerant to the ways models rewrite tokens:
// [PERSON_1], PERSON_1, [PERSON 1], [person_1], \[PERSON_1\], 【PERSON_1】, (PERSON_1),
// and for two-word types [NATIONAL_ID_1], NATIONAL_ID_1, [national id 1], [BANK-ACCOUNT-2]...
import type { TokenVault } from './tokenVault';
import { TOKEN_TYPE_PATTERN } from './tokenVault';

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

export function rehydrateDetailed(maskedText: string, vault: TokenVault): RehydrateResult {
  let restored = 0;
  const unknown: string[] = [];
  const text = maskedText.replace(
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
  return { text, restored, unknown };
}

export function rehydrate(maskedText: string, vault: TokenVault): string {
  return rehydrateDetailed(maskedText, vault).text;
}
