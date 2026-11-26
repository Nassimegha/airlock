// Adapter registry: hostname -> site adapter.
import { chatgptAdapter } from './chatgpt';
import { claudeAdapter } from './claude';
import { geminiAdapter } from './gemini';
import type { SiteAdapter } from './types';

export * from './types';
export { chatgptAdapter } from './chatgpt';
export { claudeAdapter } from './claude';
export { geminiAdapter } from './gemini';

export const ADAPTERS: readonly SiteAdapter[] = [chatgptAdapter, claudeAdapter, geminiAdapter];

/** Matches exact hosts and subdomains ("www.chatgpt.com"), case-insensitively. Ports are ignored. */
export function resolveSite(hostname: string): SiteAdapter | undefined {
  const host = hostname.split(':')[0].trim().toLowerCase();
  if (!host) return undefined;
  return ADAPTERS.find((a) => a.hosts.some((h) => host === h || host.endsWith(`.${h}`)));
}
