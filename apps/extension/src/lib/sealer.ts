// Shared in-page sealer: turns a raw prompt into sealed text, fully locally.
// Rules always run; Nano joins in when the page exposes it (Full protection).
// Tokens mode is the default. The sealed text passes leakCheck (via sanitizePayload)
// before it is returned; if personal data survives, the seal is refused instead of
// leaking. Raw text is never logged, stored, or sent anywhere by this module.
import {
  analyze,
  DEFAULT_CUSTOM_TERMS,
  FakeMapper,
  maskAnalysis,
  sanitizePayload,
  TokenVault,
  type GenerateFn,
  type ProtectionLevel,
  type SealMode,
} from '@airlock/core';

export interface SealInput {
  text: string;
  /** On-device generate function (Prompt API). Missing means rules-only (Basic). */
  nanoGenerate?: GenerateFn | undefined;
  sealMode?: SealMode;
  customTerms?: string[];
  nanoTimeoutMs?: number;
  /** Page vault: reused across seals so tokens stay stable between turns. */
  vault?: TokenVault;
  fakes?: FakeMapper;
}

export interface SealOk {
  ok: true;
  sealedText: string;
  vault: TokenVault;
  fakes?: FakeMapper;
  entityCount: number;
  protectionLevel: ProtectionLevel;
  remediated: number;
}

export interface SealRefused {
  ok: false;
  /** Short sentence for the page. Carries counts only, never raw text. */
  reason: string;
  findings: number;
}

export type SealResult = SealOk | SealRefused;

export async function sealPrompt(input: SealInput): Promise<SealResult> {
  const text = input.text;
  if (!text.trim()) {
    return {
      ok: true,
      sealedText: text,
      vault: input.vault ?? new TokenVault(),
      entityCount: 0,
      protectionLevel: 'basic',
      remediated: 0,
    };
  }
  const sealMode: SealMode = input.sealMode ?? 'tokens';
  const vault = input.vault ?? new TokenVault();
  const fakes = sealMode === 'fakes' ? (input.fakes ?? new FakeMapper()) : undefined;
  const analysis = await analyze(text, '', {
    customTerms: input.customTerms ?? DEFAULT_CUSTOM_TERMS,
    nanoGenerate: input.nanoGenerate,
    nanoTimeoutMs: input.nanoTimeoutMs ?? 20000,
    sealMode,
    ...(fakes ? { fakes } : {}),
  });
  const masked = maskAnalysis(analysis, [], vault, { sealMode, ...(fakes ? { fakes } : {}) });
  const { payload, check, remediated } = sanitizePayload(masked.text.maskedText, vault, {
    customTerms: input.customTerms ?? DEFAULT_CUSTOM_TERMS,
    ...(fakes ? { fakes } : {}),
  });
  if (!check.ok) {
    return {
      ok: false,
      reason: `Airlock blocked this prompt: ${check.findings.length} sensitive item${check.findings.length === 1 ? '' : 's'} could not be sealed.`,
      findings: check.findings.length,
    };
  }
  return {
    ok: true,
    sealedText: payload,
    vault,
    ...(fakes ? { fakes } : {}),
    entityCount: masked.text.entities.length,
    protectionLevel: analysis.protectionLevel,
    remediated,
  };
}
