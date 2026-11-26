// The masked text a user copies to paste into another AI tool (ChatGPT, Claude, Gemini...).
// It is an outgoing payload, so it passes the same final check as cloud payloads: leftover
// values are tokenized and, if a personal-data pattern still remains, nothing is returned.
import { sanitizePayload, type FakeMapper, type MaskedView } from '@airlock/core';

export type MaskedCopy = { ok: true; text: string; remediated: number } | { ok: false; findings: number };

export function maskedCopyText(
  masked: MaskedView,
  opts: { customTerms?: string[]; allowValues?: string[]; fakes?: FakeMapper } = {}
): MaskedCopy {
  const { payload, check, remediated } = sanitizePayload(masked.text.maskedText, masked.vault, opts);
  return check.ok ? { ok: true, text: payload, remediated } : { ok: false, findings: check.findings.length };
}
