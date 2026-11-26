/**
 * Generic entity types. Country-specific formats (US SSN, UK NI number, Moroccan CIN, Indian
 * Aadhaar...) all map to these, so tokens and dashboards read the same in every country.
 */
export type EntityType =
  | 'PERSON'
  | 'ORG'
  | 'HEALTH'
  | 'ADDRESS'
  /** Case, file, contract, member, invoice and other reference numbers. */
  | 'ID'
  /** National and social security IDs: SSN, UK NI number, French NIR, Moroccan CIN, Aadhaar, PAN, DNI... */
  | 'NATIONAL_ID'
  | 'PASSPORT'
  | 'MONEY'
  | 'PHONE'
  | 'EMAIL'
  | 'IBAN'
  /** Bank account details: Moroccan RIB, UK sort code + account, US routing + account (when labelled). */
  | 'BANK_ACCOUNT'
  /** Payment card numbers (Luhn-validated). */
  | 'CARD'
  | 'DATE'
  | 'CUSTOM'
  | 'OTHER';

export const ALL_ENTITY_TYPES: EntityType[] = [
  'PERSON',
  'ORG',
  'HEALTH',
  'ADDRESS',
  'ID',
  'NATIONAL_ID',
  'PASSPORT',
  'MONEY',
  'PHONE',
  'EMAIL',
  'IBAN',
  'BANK_ACCOUNT',
  'CARD',
  'DATE',
  'CUSTOM',
  'OTHER',
];

/** Default set of types that get masked (mirrors Remote Config `masked_entity_types`). */
export const DEFAULT_MASKED_TYPES: EntityType[] = ALL_ENTITY_TYPES.filter((t) => t !== 'OTHER');

/**
 * Structured identifiers: always masked, whatever the policy says. The user cannot un-mask them,
 * and the leak check catches them by pattern even when detection missed them.
 */
export const STRUCTURED_TYPES: EntityType[] = [
  'EMAIL',
  'PHONE',
  'IBAN',
  'BANK_ACCOUNT',
  'CARD',
  'NATIONAL_ID',
  'PASSPORT',
];

export function isStructuredType(type: EntityType): boolean {
  return STRUCTURED_TYPES.includes(type);
}

/** Type names used before the locale packs (kept so old policies and Remote Config values still work). */
export const LEGACY_ENTITY_TYPES: Readonly<Record<string, EntityType>> = {
  CIN: 'NATIONAL_ID',
  RIB: 'BANK_ACCOUNT',
};

/** Maps a list of type names (policy, Remote Config) to known types: legacy names are renamed, unknown ones dropped. */
export function normalizeEntityTypes(list: readonly string[] | null | undefined): EntityType[] {
  const out = new Set<EntityType>();
  for (const raw of list ?? []) {
    const t = String(raw).trim().toUpperCase();
    const type = (ALL_ENTITY_TYPES as string[]).includes(t) ? (t as EntityType) : LEGACY_ENTITY_TYPES[t];
    if (type) out.add(type);
  }
  return [...out];
}

/**
 * Country locale packs. The international core (emails, international phones, IBAN, cards,
 * passports, dates, amounts...) is always on; each pack adds one country's or region's formats.
 */
export type LocaleId = 'US' | 'UK' | 'EU' | 'FR' | 'MA' | 'IN';

export const ALL_LOCALES: LocaleId[] = ['US', 'UK', 'EU', 'FR', 'MA', 'IN'];

/** Where a detection came from. */
export type DetectionSource = 'rule' | 'nano' | 'custom' | 'propagated';

/** A raw span found in a text, before tokens are assigned. */
export interface Detection {
  type: EntityType;
  start: number;
  end: number;
  text: string;
  source: DetectionSource;
  confidence?: number;
}

export interface Entity {
  id: string;
  type: EntityType;
  text: string;
  start: number;
  end: number;
  token: string;
  /** Fake stand-in used in place of the token when sealMode is 'fakes'. */
  fake?: string;
  source?: DetectionSource;
  confidence?: number;
}

/** How sealed text carries entities: opaque tokens (default) or realistic fake identities. */
export type SealMode = 'tokens' | 'fakes';

export interface MaskResult {
  maskedText: string;
  entities: Entity[];
  tokensCount: number;
  originalText: string;
  sealMode?: SealMode;
}

export type ProtectionLevel = 'full' | 'basic';

export type Route = 'local' | 'cloud' | 'outbox' | 'blocked';

export interface RouteDecision {
  route: Route;
  reason: string;
  model: string;
  /** True when the cloud call should use Google Search grounding. */
  grounding?: boolean;
  fallback?: boolean;
}

export type Surface = 'web' | 'extension' | 'android';

export interface PrivacyReceipt {
  id?: string;
  createdAt: number | string | unknown;
  surface: Surface;
  route: 'local' | 'cloud';
  entityCounts: Record<string, number>;
  piiSent: number; // Must always be 0
  payloadSha256: string;
  latencyMs: number;
  protectionLevel: ProtectionLevel;
  model?: string;
  grounded?: boolean;
  queuedOffline?: boolean;
  uid?: string;
}

export interface TeamPolicy {
  id: string;
  name: string;
  customTerms: string[];
  entityTypes: EntityType[];
  /** Enabled locale packs. Missing means every pack (the safest default); [] means the international core only. */
  locales?: LocaleId[];
  /**
   * Privacy score below which a send is blocked. Missing means the default
   * block threshold (see DEFAULT_BLOCK_THRESHOLD in guard/privacyScore).
   */
  scoreThreshold?: number;
  /** How sealed text carries entities. Missing means 'tokens' (the default). */
  maskingMode?: SealMode;
  updatedAt: number | string | unknown;
  updatedBy: string;
}

/** Default masking mode for teams whose policy does not set one. */
export const DEFAULT_MASKING_MODE: SealMode = 'tokens';

export interface Team {
  id: string;
  name: string;
  createdAt: number | string | unknown;
  memberUids: string[];
}
