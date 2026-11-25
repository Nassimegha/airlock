// TODO(claude-code): Implement post-generation leak check to ensure no raw unmasked PII was emitted or leaked.
import type { Entity } from './types';

export function leakCheck(_text: string, _knownEntities: Entity[]): boolean {
  // Stub implementation: returns true if leak-free, false if any leak detected
  return true;
}
