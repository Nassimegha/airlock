export type EntityType =
  | 'PERSON'
  | 'ORG'
  | 'HEALTH'
  | 'ADDRESS'
  | 'ID'
  | 'MONEY'
  | 'PHONE'
  | 'EMAIL'
  | 'IBAN'
  | 'CIN'
  | 'RIB'
  | 'DATE'
  | 'CUSTOM'
  | 'OTHER';

export const ALL_ENTITY_TYPES: EntityType[] = [
  'PERSON',
  'ORG',
  'HEALTH',
  'ADDRESS',
  'ID',
  'MONEY',
  'PHONE',
  'EMAIL',
  'IBAN',
  'CIN',
  'RIB',
  'DATE',
  'CUSTOM',
  'OTHER',
];

/** Default set of types that get masked (mirrors Remote Config `masked_entity_types`). */
export const DEFAULT_MASKED_TYPES: EntityType[] = [
  'PERSON',
  'ORG',
  'HEALTH',
  'ADDRESS',
  'ID',
  'MONEY',
  'PHONE',
  'EMAIL',
  'IBAN',
  'CIN',
  'RIB',
  'DATE',
  'CUSTOM',
];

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
  source?: DetectionSource;
  confidence?: number;
}

export interface MaskResult {
  maskedText: string;
  entities: Entity[];
  tokensCount: number;
  originalText: string;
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
  updatedAt: number | string | unknown;
  updatedBy: string;
}

export interface Team {
  id: string;
  name: string;
  createdAt: number | string | unknown;
  memberUids: string[];
}
