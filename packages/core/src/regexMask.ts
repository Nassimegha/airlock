// Rule-based detection ("Basic protection"). Runs fully on-device, no model needed.
// Rules = the always-on international core + the enabled locale packs (see locales.ts),
// plus the team's custom terms. Overlapping spans are merged so nothing leaks at the edges.
import type { Detection, EntityType, LocaleId, MaskResult, TeamPolicy } from './types';
import { DEFAULT_MASKED_TYPES, STRUCTURED_TYPES, normalizeEntityTypes } from './types';
import { patternsFor, type PatternRule } from './locales';
import { TokenVault } from './tokenVault';
import { buildMask } from './mask';

export interface DetectOptions {
  /** Team custom terms (client names, case numbers, project code names). Always masked. */
  customTerms?: string[];
  /** Entity types to keep. Defaults to DEFAULT_MASKED_TYPES. Structured identifiers are always kept. */
  types?: EntityType[];
  /** Locale packs to use. Undefined means every pack (safest); [] means the international core only. */
  locales?: LocaleId[];
}

/** Higher wins when two spans partially overlap. */
export const TYPE_PRIORITY: Record<EntityType, number> = {
  EMAIL: 95,
  IBAN: 92,
  CARD: 91,
  BANK_ACCOUNT: 90,
  PASSPORT: 89,
  NATIONAL_ID: 88,
  PHONE: 85,
  ID: 80,
  CUSTOM: 75,
  MONEY: 70,
  PERSON: 60,
  ORG: 55,
  ADDRESS: 50,
  HEALTH: 45,
  DATE: 20,
  OTHER: 10,
};

const TRAILING = /[\s.,;:'’-]+$/u;

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Builds a tolerant regex for a team custom term. Terms ending with n°/#/: also swallow the code that follows. */
export function customTermRegex(term: string): RegExp | null {
  const t = term.trim();
  if (t.length < 2) return null;
  const body = t.split(/\s+/).map(escapeRe).join('\\s+');
  const startB = /^[\p{L}\p{N}]/u.test(t) ? '(?<![\\p{L}\\p{N}])' : '';
  const takesCode = /(?:n°|nº|no\.?|#|:|number)$/iu.test(t);
  const tail = takesCode
    ? '(?:\\s*[\\p{L}\\p{N}][\\p{L}\\p{N}/-]*\\p{N}[\\p{L}\\p{N}/-]*)?'
    : /[\p{L}\p{N}]$/u.test(t)
      ? '(?![\\p{L}\\p{N}])'
      : '';
  return new RegExp(`${startB}${body}${tail}`, 'giu');
}

function runRule(text: string, rule: PatternRule, out: Detection[]): void {
  for (const m of text.matchAll(rule.re)) {
    let value = m[0];
    let start = m.index ?? 0;
    if (rule.group) {
      const g = m[rule.group];
      if (!g) continue;
      start = m.indices?.[rule.group]?.[0] ?? start + m[0].indexOf(g);
      value = g;
    }
    // Trim trailing punctuation / spaces that patterns may catch.
    const trailing = rule.trim ?? TRAILING;
    let kept: string | null = value.replace(trailing, '');
    if (kept && rule.refine) kept = rule.refine(kept)?.replace(trailing, '') ?? null;
    if (!kept) continue;
    if (rule.validate && !rule.validate(kept)) continue;
    out.push({ type: rule.type, start, end: start + kept.length, text: kept, source: 'rule' });
  }
}

/**
 * Raw detections from the rules of the enabled packs and the custom terms, before overlap
 * resolution. `only` restricts the run to some types (the leak check uses it).
 */
export function detectRaw(text: string, opts: DetectOptions = {}, only?: ReadonlySet<EntityType>): Detection[] {
  const out: Detection[] = [];
  for (const rule of patternsFor(opts.locales)) {
    if (!only || only.has(rule.type)) runRule(text, rule, out);
  }
  if (only && !only.has('CUSTOM')) return out;
  for (const term of opts.customTerms ?? []) {
    const re = customTermRegex(term);
    if (!re) continue;
    for (const m of text.matchAll(re)) {
      const value = m[0].replace(/[\s.,;:]+$/u, '');
      if (!value) continue;
      out.push({ type: 'CUSTOM', start: m.index ?? 0, end: (m.index ?? 0) + value.length, text: value, source: 'custom' });
    }
  }
  return out;
}

/**
 * Overlap resolution: overlapping spans are merged into one span covering their union (so nothing
 * leaks at the edges). The type is taken from the highest-priority span that covers the whole
 * union, or else from the highest-priority span in the cluster.
 */
export function resolveOverlaps(text: string, detections: Detection[]): Detection[] {
  const sorted = [...detections]
    .filter((d) => d.end > d.start)
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const result: Detection[] = [];
  let cluster: Detection[] = [];
  let cEnd = -1;

  const flush = () => {
    if (!cluster.length) return;
    const start = Math.min(...cluster.map((d) => d.start));
    const end = Math.max(...cluster.map((d) => d.end));
    const byPriority = (a: Detection, b: Detection) =>
      TYPE_PRIORITY[b.type] - TYPE_PRIORITY[a.type] || (b.confidence ?? 0) - (a.confidence ?? 0);
    const covering = cluster.filter((d) => d.start === start && d.end === end).sort(byPriority);
    const winner = covering[0] ?? [...cluster].sort(byPriority)[0];
    result.push({ ...winner, start, end, text: text.slice(start, end) });
    cluster = [];
  };

  for (const d of sorted) {
    if (d.start < cEnd) {
      cluster.push(d);
      cEnd = Math.max(cEnd, d.end);
    } else {
      flush();
      cluster = [d];
      cEnd = d.end;
    }
  }
  flush();
  return result;
}

/**
 * Keeps only the allowed types. Structured identifiers (STRUCTURED_TYPES) and custom terms are
 * always kept: a policy can never switch them off. Legacy names (CIN, RIB) are understood.
 */
export function filterTypes(detections: Detection[], types?: readonly string[]): Detection[] {
  const listed = normalizeEntityTypes(types);
  const allowed = new Set<EntityType>(listed.length ? listed : DEFAULT_MASKED_TYPES);
  for (const t of STRUCTURED_TYPES) allowed.add(t);
  allowed.add('CUSTOM');
  return detections.filter((d) => allowed.has(d.type));
}

/**
 * Rule-based detection: type filtering first (so a disabled type can never hide an identifier
 * inside its span), then overlap resolution.
 */
export function detectRegex(text: string, opts: DetectOptions = {}): Detection[] {
  return resolveOverlaps(text, filterTypes(detectRaw(text, opts), opts.types));
}

/** Convenience: rule-only masking with a fresh vault (Basic protection). */
export function regexMask(
  text: string,
  policy?: Pick<TeamPolicy, 'customTerms' | 'entityTypes' | 'locales'> | DetectOptions,
  vault: TokenVault = new TokenVault()
): MaskResult {
  const opts: DetectOptions =
    policy && 'entityTypes' in policy
      ? { customTerms: policy.customTerms, types: policy.entityTypes, locales: policy.locales }
      : (policy as DetectOptions | undefined) ?? {};
  return buildMask(text, detectRegex(text, opts), vault, opts.types);
}
