// Leak check: runs on EVERY payload before it leaves the device.
// A payload passes only if it contains no original value from the vault and no rule hit
// for structured identifiers (email, phone, IBAN, RIB, CIN) or team custom terms.
import type { EntityType } from './types';
import type { TokenVault } from './tokenVault';
import { nameWords, stripAccents } from './tokenVault';
import { detectRaw } from './regexMask';

export interface LeakFinding {
  type: EntityType;
  reason: 'original-value' | 'pattern';
  /** Redacted hint for the UI, never the full value (e.g. "Y••••• B•••••"). */
  hint: string;
  start?: number;
  end?: number;
}

export interface LeakCheckResult {
  ok: boolean;
  findings: LeakFinding[];
}

export interface LeakCheckOptions {
  customTerms?: string[];
  /** Values the user explicitly marked as "not sensitive". Ignored by the value check. */
  allowValues?: string[];
}

/** Types that are always caught by pattern, even if the detector missed them in the source. */
const STRUCTURED: EntityType[] = ['EMAIL', 'PHONE', 'IBAN', 'RIB', 'CIN'];
const TOKEN_RE = /\[[A-Z]+_\d+\]/g;
const PARTICLES = new Set(['el', 'al', 'ben', 'bel', 'ait', 'ou', 'bin', 'bint', 'de', 'du', 'la', 'le']);

export function redactHint(value: string): string {
  return value
    .split(/\s+/)
    .map((w) => (w.length <= 1 ? '•' : w[0] + '•'.repeat(Math.min(w.length - 1, 6))))
    .join(' ');
}

const fold = (s: string) => stripAccents(s.toLowerCase());
const alnum = (s: string) => s.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

function containsWord(haystackFolded: string, needle: string): boolean {
  const body = fold(needle)
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  if (!body) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'u').test(haystackFolded);
}

export function leakCheck(
  payload: string,
  vault?: TokenVault,
  opts: LeakCheckOptions = {}
): LeakCheckResult {
  const findings: LeakFinding[] = [];
  // Tokens are safe by construction; blank them so they never trigger a rule.
  const scrubbed = payload.replace(TOKEN_RE, (t) => ' '.repeat(t.length));
  const folded = fold(scrubbed);
  const compact = alnum(scrubbed);
  const allowed = new Set((opts.allowValues ?? []).map(fold));

  // 1) No original value may appear in the payload.
  if (vault) {
    const seen = new Set<string>();
    for (const { type, value } of vault.values()) {
      if (allowed.has(fold(value))) continue;
      const key = `${type}:${fold(value)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      let hit = false;
      if (type === 'PHONE') {
        const d = value.replace(/\D/g, '').slice(-9);
        hit = d.length >= 8 && scrubbed.replace(/\D/g, '').includes(d);
      } else if (type === 'RIB' || type === 'IBAN' || type === 'CIN' || type === 'ID') {
        const c = alnum(value);
        hit = c.length >= 5 && compact.includes(c);
      } else if (type === 'PERSON') {
        hit = containsWord(folded, value);
        // Any significant part of a full name counts too ("Benali" from "Youssef Benali").
        if (!hit) {
          hit = nameWords(value).some(
            (w) => w.length >= 4 && !PARTICLES.has(w) && !allowed.has(w) && containsWord(folded, w)
          );
        }
      } else {
        hit = value.trim().length >= 3 && containsWord(folded, value);
      }
      if (hit) findings.push({ type, reason: 'original-value', hint: redactHint(value) });
    }
  }

  // 2) No structured identifier or custom term may appear, even one the detector missed.
  // Raw rule hits (no overlap resolution) so a structured value can never hide inside another span.
  const hits = detectRaw(scrubbed, { customTerms: opts.customTerms }).filter(
    (d) => STRUCTURED.includes(d.type) || d.type === 'CUSTOM'
  );
  for (const d of hits) {
    if (allowed.has(fold(d.text))) continue;
    findings.push({ type: d.type, reason: 'pattern', hint: redactHint(d.text), start: d.start, end: d.end });
  }

  return { ok: findings.length === 0, findings };
}
