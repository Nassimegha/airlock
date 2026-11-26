// Leak check: runs on EVERY payload before it leaves the device.
// A payload passes only if it contains no original value from the vault and no rule hit for a
// structured identifier (STRUCTURED_TYPES: email, phone, IBAN, bank account, card, national ID,
// passport) or a team custom term.
//
// Locale decision: the pattern scan ALWAYS uses every locale pack, whatever the team enabled for
// detection. A false positive here only costs extra masking (sanitizePayload swaps it for a token);
// a miss would leak. So a team that disabled MA still never sends a Moroccan CIN in clear.
import type { EntityType } from './types';
import { ALL_LOCALES, STRUCTURED_TYPES } from './types';
import type { TokenVault } from './tokenVault';
import { nameWords, stripAccents } from './tokenVault';
import { resolveFakeList, type FakeRegistry } from './seal/fakeIdentity';
import { detectRaw } from './regexMask';
import { NAME_PARTICLES } from './lexicon';
import { alnumOf, digitsOf } from './validators';

export interface LeakFinding {
  type: EntityType;
  reason: 'original-value' | 'pattern';
  /** Redacted hint for the UI, never the full value (e.g. "Y••••• B•••••"). */
  hint: string;
  /** Position in the payload, when known (then sanitizePayload can replace it). */
  start?: number;
  end?: number;
}

export interface LeakCheckResult {
  ok: boolean;
  findings: LeakFinding[];
}

export interface LeakCheckOptions {
  customTerms?: string[];
  /** Values the user explicitly marked as "not sensitive". Never applies to structured identifiers. */
  allowValues?: string[];
  /**
   * Registered fake identities (a FakeMapper or a plain list): exact occurrences are blanked
   * before the pattern scan, so fakes never produce pattern findings. Original vault values
   * in the payload still fail.
   */
  fakes?: FakeRegistry;
}

/** Matches every token shape we emit, including two-word types: [PERSON_1], [NATIONAL_ID_2], [BANK_ACCOUNT_1]. */
export const TOKEN_RE = /\[[A-Z]+(?:_[A-Z]+)*_\d+\]/g;

/** Values compared character by character, whatever the separators ("0661-234-567" = "+212 661 23 45 67"). */
const NUMBER_LIKE: EntityType[] = ['IBAN', 'BANK_ACCOUNT', 'CARD', 'NATIONAL_ID', 'PASSPORT', 'ID'];
const PATTERN_TYPES: ReadonlySet<EntityType> = new Set<EntityType>([...STRUCTURED_TYPES, 'CUSTOM']);

export function redactHint(value: string): string {
  return value
    .split(/\s+/)
    .map((w) => (w.length <= 1 ? '•' : w[0] + '•'.repeat(Math.min(w.length - 1, 6))))
    .join(' ');
}

const fold = (s: string) => stripAccents(s.toLowerCase());
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function containsWord(haystackFolded: string, needle: string): boolean {
  const body = fold(needle).trim().split(/\s+/).map(escapeRe).join('\\s+');
  if (!body) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'u').test(haystackFolded);
}

/**
 * Finds `chars` in the payload with up to 3 separators between characters, so a value rewritten
 * as "FR76-3000-6000..." or "0661.234.567" is still found, with its position.
 */
function findLoose(haystack: string, chars: string, opts: { endsNumber?: boolean } = {}): { start: number; end: number } | null {
  const body = chars.split('').map(escapeRe).join('[^A-Za-z0-9]{0,3}');
  const re = new RegExp(`${body}${opts.endsNumber ? '(?!\\d)' : ''}`, 'i');
  const m = re.exec(haystack);
  return m ? { start: m.index, end: m.index + m[0].length } : null;
}

/** Blanks every occurrence of each fake (case-insensitive, same length) so pattern rules skip them. */
function blankFakes(text: string, fakes: readonly string[]): string {
  let out = text;
  const sorted = fakes.filter((f) => f && f.trim().length >= 2).sort((a, b) => b.length - a.length);
  for (const f of sorted) out = out.replace(new RegExp(escapeRe(f), 'gi'), (m) => ' '.repeat(m.length));
  return out;
}

/** Widens a phone hit to its prefix ("+212 ", "0", "+44 (0)") so the whole number gets replaced. */
function withPhonePrefix(haystack: string, span: { start: number; end: number }): { start: number; end: number } {
  let i = span.start;
  while (i > 0 && span.start - i < 8 && /[\d+().\- ]/.test(haystack[i - 1])) i--;
  while (i < span.start && haystack[i] === ' ') i++;
  return { start: i, end: span.end };
}

export function leakCheck(payload: string, vault?: TokenVault, opts: LeakCheckOptions = {}): LeakCheckResult {
  const findings: LeakFinding[] = [];
  // Tokens are safe by construction; blank them (same length) so they never trigger a rule.
  const scrubbed = payload.replace(TOKEN_RE, (t) => ' '.repeat(t.length));
  const folded = fold(scrubbed);
  const allowed = new Set((opts.allowValues ?? []).map(fold));

  // 1) No original value may appear in the payload.
  if (vault) {
    const seen = new Set<string>();
    for (const { type, value } of vault.values()) {
      const structured = STRUCTURED_TYPES.includes(type);
      if (!structured && allowed.has(fold(value))) continue;
      const key = `${type}:${fold(value)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      let span: { start: number; end: number } | null = null;
      let hit = false;
      if (type === 'PHONE') {
        const d = digitsOf(value).slice(-9);
        const found = d.length >= 8 ? findLoose(scrubbed, d, { endsNumber: true }) : null;
        span = found && withPhonePrefix(scrubbed, found);
      } else if (NUMBER_LIKE.includes(type)) {
        const c = alnumOf(value);
        if (c.length >= 5) span = findLoose(scrubbed, c);
      } else if (type === 'PERSON') {
        hit = containsWord(folded, value);
        // Any significant part of a full name counts too ("Benali" from "Youssef Benali", "Berg" from "Pieter van der Berg").
        if (!hit) {
          hit = nameWords(value).some(
            (w) => w.length >= 4 && !NAME_PARTICLES.has(w) && !allowed.has(w) && containsWord(folded, w)
          );
        }
      } else {
        hit = value.trim().length >= 3 && containsWord(folded, value);
      }
      if (span) findings.push({ type, reason: 'original-value', hint: redactHint(value), ...span });
      else if (hit) findings.push({ type, reason: 'original-value', hint: redactHint(value) });
    }
  }

  // 2) No structured identifier or custom term may appear, even one the detector missed (or one
  // from a pack the team disabled). Raw rule hits, no overlap resolution, every locale pack.
  // Registered fakes are blanked first (same length, so positions stay valid).
  const patternText = blankFakes(scrubbed, resolveFakeList(opts.fakes));
  const hits = detectRaw(patternText, { customTerms: opts.customTerms, locales: ALL_LOCALES }, PATTERN_TYPES);
  for (const d of hits) {
    if (d.type === 'CUSTOM' && allowed.has(fold(d.text))) continue;
    findings.push({ type: d.type, reason: 'pattern', hint: redactHint(d.text), start: d.start, end: d.end });
  }

  return { ok: findings.length === 0, findings };
}
