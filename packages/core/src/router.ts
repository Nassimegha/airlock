// TODO(claude-code): Implement routing decision (local Gemini Nano vs cloud Gemini with reason).
import type { RouteDecision } from './types';

export function decideRoute(_text: string, _hasNano: boolean): RouteDecision {
  // Stub implementation
  return {
    route: 'local',
    reason: 'Stub routing: local default',
    model: 'gemini-nano',
  };
}
