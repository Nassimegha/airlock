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

export interface Entity {
  id: string;
  type: EntityType;
  text: string;
  start: number;
  end: number;
  token: string;
  confidence?: number;
}

export interface MaskResult {
  maskedText: string;
  entities: Entity[];
  tokensCount: number;
  originalText: string;
}

export interface RouteDecision {
  route: 'local' | 'cloud';
  reason: string;
  model: string;
  fallback?: boolean;
}

export interface PrivacyReceipt {
  id: string;
  createdAt: number | string;
  surface: 'web' | 'extension' | 'android';
  route: 'local' | 'cloud';
  entityCounts: Record<string, number>;
  piiSent: number; // Must always be 0
  payloadSha256: string;
  latencyMs: number;
  protectionLevel: 'full' | 'basic';
}

export interface TeamPolicy {
  id: string;
  name: string;
  customTerms: string[];
  entityTypes: EntityType[];
  updatedAt: number | string;
  updatedBy: string;
}
