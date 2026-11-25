// TODO(claude-code): Implement on-device Gemini Nano masking with structured JSON output via Firebase AI Logic.
import type { MaskResult, TeamPolicy } from './types';

export async function nanoMask(text: string, _policy?: TeamPolicy): Promise<MaskResult> {
  // Stub implementation
  return {
    maskedText: text,
    entities: [],
    tokensCount: 0,
    originalText: text,
  };
}
