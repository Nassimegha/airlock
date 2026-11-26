// Privacy receipts: proof of what left the device, without any sensitive content.
// A receipt carries counts, route, latency, protection level and the SHA-256 of the exact
// sealed payload — never raw text (HARD RULE). Anyone can recompute the hash with
// verifyReceipt to check a payload matches a receipt.
import type { ReceiptDraft } from '../pipeline';
import type { ProtectionLevel, Surface } from '../types';
import { sha256Hex } from '../hash';

export interface BuildReceiptInput {
  surface: Surface;
  route: 'local' | 'cloud';
  entityCounts: Record<string, number>;
  payloadSha256: string;
  latencyMs: number;
  protectionLevel: ProtectionLevel;
  model?: string;
  grounded?: boolean;
}

/** Builds a receipt draft. piiSent is always 0: receipts only exist for clean payloads. */
export function buildReceipt(input: BuildReceiptInput): ReceiptDraft {
  return {
    surface: input.surface,
    route: input.route,
    entityCounts: { ...input.entityCounts },
    piiSent: 0,
    payloadSha256: input.payloadSha256,
    latencyMs: Math.max(0, Math.round(input.latencyMs)),
    protectionLevel: input.protectionLevel,
    ...(input.model !== undefined ? { model: input.model } : {}),
    ...(input.grounded !== undefined ? { grounded: input.grounded } : {}),
  };
}

/**
 * Recomputes the SHA-256 of `payload` and compares it with the receipt hash.
 * The comparison trims whitespace and ignores case so pasted hashes still verify.
 */
export async function verifyReceipt(payload: string, sha256: string): Promise<boolean> {
  return (await sha256Hex(payload)) === sha256.trim().toLowerCase();
}
