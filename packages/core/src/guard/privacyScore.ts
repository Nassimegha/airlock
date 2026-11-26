// Privacy score: how much sensitive content a text still holds, on a 0-100 scale.
// Pure function, no I/O. The main use is scoring the sealed (outgoing) payload: an empty
// detection list means nothing sensitive remains and scores 100. It also works on raw text
// to show what was found before masking.
//
// Formula (deterministic: the same detections always give the same score, whatever their
// order, because only per-type counts feed the sum):
//   penalty(d) = weights[d.type] ?? DEFAULT_SCORE_WEIGHT
//   score = max(0, round(100 - sum of penalties))
//   blocked = score < blockThreshold
//
// HARD RULE: the result carries counts and type labels only, never the detected text, so it
// is safe to log, display and store.
import type { Detection, EntityType } from '../types';

/** Default penalty points per detection, by severity. Structured identifiers cost the most. */
export const DEFAULT_SCORE_WEIGHTS: Record<EntityType, number> = {
  PERSON: 8,
  ORG: 4,
  HEALTH: 10,
  ADDRESS: 8,
  ID: 8,
  NATIONAL_ID: 15,
  PASSPORT: 15,
  MONEY: 4,
  PHONE: 10,
  EMAIL: 10,
  IBAN: 15,
  BANK_ACCOUNT: 15,
  CARD: 15,
  DATE: 3,
  CUSTOM: 8,
  OTHER: 2,
};

/** Penalty for a type missing from the weights map. */
export const DEFAULT_SCORE_WEIGHT = 8;

/** Default policy threshold: a score strictly below this blocks the send. */
export const DEFAULT_BLOCK_THRESHOLD = 50;

export interface PrivacyScoreOptions {
  /** Per-type penalty overrides; types not listed keep their default weight. */
  weights?: Partial<Record<EntityType, number>>;
  /** Block when score < blockThreshold. Defaults to DEFAULT_BLOCK_THRESHOLD. */
  blockThreshold?: number;
}

export interface PrivacyScore {
  /** 0-100; higher means less sensitive content in the scored text. */
  score: number;
  /** Detection counts by entity type. */
  found: Record<string, number>;
  /** Human-readable reasons ("2 email addresses"), sorted by type for determinism. */
  atRisk: string[];
  /** True when score < blockThreshold. */
  blocked: boolean;
}

const TYPE_LABELS: Record<EntityType, [string, string]> = {
  PERSON: ['person name', 'person names'],
  ORG: ['organisation', 'organisations'],
  HEALTH: ['health mention', 'health mentions'],
  ADDRESS: ['address', 'addresses'],
  ID: ['reference number', 'reference numbers'],
  NATIONAL_ID: ['national ID', 'national IDs'],
  PASSPORT: ['passport number', 'passport numbers'],
  MONEY: ['amount', 'amounts'],
  PHONE: ['phone number', 'phone numbers'],
  EMAIL: ['email address', 'email addresses'],
  IBAN: ['IBAN', 'IBANs'],
  BANK_ACCOUNT: ['bank account', 'bank accounts'],
  CARD: ['card number', 'card numbers'],
  DATE: ['date', 'dates'],
  CUSTOM: ['custom term', 'custom terms'],
  OTHER: ['item', 'items'],
};

export function scoreDetections(
  detections: readonly Detection[],
  opts: PrivacyScoreOptions = {}
): PrivacyScore {
  const weights: Record<EntityType, number> = { ...DEFAULT_SCORE_WEIGHTS, ...opts.weights };
  const found: Record<string, number> = {};
  let penalty = 0;
  for (const d of detections) {
    found[d.type] = (found[d.type] ?? 0) + 1;
    penalty += weights[d.type] ?? DEFAULT_SCORE_WEIGHT;
  }
  const score = Math.max(0, Math.round(100 - penalty));
  const threshold = opts.blockThreshold ?? DEFAULT_BLOCK_THRESHOLD;
  const atRisk = Object.keys(found)
    .sort()
    .map((t) => {
      const n = found[t];
      const [one, many] = TYPE_LABELS[t as EntityType] ?? (['item', 'items'] as [string, string]);
      return `${n} ${n === 1 ? one : many}`;
    });
  return { score, found, atRisk, blocked: score < threshold };
}
