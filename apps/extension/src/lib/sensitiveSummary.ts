// Short summary of what Airlock's rules found in a pasted text, shown by the paste toast.
// Runs fully on-device (rules only: no model, no network). Labels are derived from the detected
// entity types, so new locale packs and types show up without code changes here.
import { detectRegex, type DetectOptions } from '@airlock/core';

export interface DetectionLike {
  type: string;
  text: string;
  start?: number;
}

export interface SensitiveSummary {
  /** Distinct sensitive values (the same value seen twice counts once). */
  count: number;
  /** Detected types: strong signals first, then names, then weak ones; each group in order of appearance. */
  types: string[];
  /** True when the toast is worth showing. */
  warn: boolean;
  /** True when only the beginning of a very long text was scanned. */
  partial: boolean;
}

/** Only the beginning of a huge paste is scanned, so the page stays responsive. */
export const MAX_SCAN_CHARS = 100_000;

/** Too common to warn about on their own: a date or an amount alone is rarely personal data. */
const WEAK_TYPES = new Set(['DATE', 'MONEY', 'OTHER']);
/** Name heuristics can misfire on one capitalised word, so names alone warn from two distinct values. */
const NAME_TYPES = new Set(['PERSON', 'ORG']);

/** 0 = strong signal (any type not listed above, including future ones), 1 = name, 2 = weak. */
const rank = (type: string) => (WEAK_TYPES.has(type) ? 2 : NAME_TYPES.has(type) ? 1 : 0);

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}@]+/gu, '');

export function summarizeDetections(detections: readonly DetectionLike[], partial = false): SensitiveSummary {
  const ordered = [...detections].sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  const values = new Set<string>();
  const names = new Set<string>();
  const firstSeen = new Map<string, number>();
  let strong = false;
  for (const d of ordered) {
    const type = String(d.type).toUpperCase();
    const value = fold(d.text);
    if (!value) continue;
    values.add(value);
    if (!firstSeen.has(type)) firstSeen.set(type, firstSeen.size);
    const r = rank(type);
    if (r === 0) strong = true;
    else if (r === 1) names.add(value);
  }
  const types = [...firstSeen.keys()].sort((a, b) => rank(a) - rank(b) || firstSeen.get(a)! - firstSeen.get(b)!);
  return { count: values.size, types, warn: strong || names.size >= 2, partial };
}

/** Rule-based scan of a pasted text (Basic protection rules + team terms). */
export function scanText(text: string, opts: DetectOptions = {}): SensitiveSummary {
  const partial = text.length > MAX_SCAN_CHARS;
  return summarizeDetections(detectRegex(partial ? text.slice(0, MAX_SCAN_CHARS) : text, opts), partial);
}

/** Friendlier words for a few generic types; every other type is spelled out from its own name. */
const FRIENDLY: Record<string, string> = {
  PERSON: 'name',
  ORG: 'organization',
  HEALTH: 'health info',
  MONEY: 'amount',
  CUSTOM: 'team term',
};
/** Kept in capitals when a type name is spelled out, e.g. NATIONAL_ID -> "national ID". */
const ACRONYMS = new Set(['ID', 'IBAN', 'BIC', 'SWIFT', 'SSN', 'TIN', 'VAT', 'PIN', 'IP', 'URL', 'DOB', 'NHS', 'NI']);

export function typeLabel(type: string): string {
  const t = String(type).toUpperCase();
  if (FRIENDLY[t]) return FRIENDLY[t];
  const words = t.split(/[_\s-]+/).filter(Boolean);
  // A short one-word type is a code ("ID", "SSN"): keep it as written.
  if (words.length === 1 && words[0].length <= 3) return words[0];
  return words.map((w) => (ACRONYMS.has(w) ? w : w.toLowerCase())).join(' ');
}

/** "3 sensitive items" + "ID, phone, email…" (at most `maxKinds` kinds, most telling first). */
export function describeSummary(s: SensitiveSummary, maxKinds = 3): { items: string; kinds: string } {
  const items = `${s.partial ? 'at least ' : ''}${s.count} sensitive item${s.count === 1 ? '' : 's'}`;
  const labels = [...new Set(s.types.map(typeLabel))];
  const kinds = labels.slice(0, maxKinds).join(', ') + (labels.length > maxKinds ? '…' : '');
  return { items, kinds };
}

export function toastMessage(s: SensitiveSummary): string {
  const { items, kinds } = describeSummary(s);
  return `This looks like it contains ${items} (${kinds}). Protect it?`;
}
