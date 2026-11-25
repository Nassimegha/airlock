import { Cloud, Cpu, Inbox, ShieldAlert, ShieldCheck, Shield } from 'lucide-react';
import type { ProtectionLevel, Route } from '@airlock/core';

const ROUTES: Record<Route, { label: string; cls: string; Icon: typeof Cpu }> = {
  local: { label: 'On-device', cls: 'border-seal/40 bg-seal-deep text-seal', Icon: Cpu },
  cloud: { label: 'Cloud, masked', cls: 'border-sky/40 bg-sky-deep text-sky', Icon: Cloud },
  outbox: { label: 'Queued offline', cls: 'border-signal/40 bg-signal-deep text-signal', Icon: Inbox },
  blocked: { label: 'Blocked', cls: 'border-alert/40 bg-alert-dim text-alert', Icon: ShieldAlert },
};

export function RouteBadge({ route, fallback }: { route: Route; fallback?: boolean }) {
  const r = ROUTES[route];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${r.cls}`}>
      <r.Icon className="h-3.5 w-3.5" aria-hidden />
      {r.label}
      {fallback && <span className="opacity-70">(fallback)</span>}
    </span>
  );
}

export function ProtectionBadge({ level, compact }: { level: ProtectionLevel; compact?: boolean }) {
  const full = level === 'full';
  const Icon = full ? ShieldCheck : Shield;
  return (
    <span
      title={
        full
          ? 'Gemini Nano runs on this device and finds names, health data and more, on top of the rules.'
          : 'No on-device model here: only rules mask data (IDs, phones, emails, common names). Review the masking before sending.'
      }
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
        full ? 'border-seal/40 bg-seal-deep text-seal' : 'border-signal/40 bg-signal-deep text-signal'
      }`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {compact ? (full ? 'Full' : 'Basic') : full ? 'Full protection' : 'Basic protection'}
    </span>
  );
}

export function TokenChip({ token, title }: { token: string; title?: string }) {
  return (
    <span className="token" title={title}>
      {token.replace(/^\[|\]$/g, '')}
    </span>
  );
}
