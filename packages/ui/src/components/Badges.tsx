import { Cloud, Cpu, Inbox, Shield, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { ProtectionLevel, Route } from '@airlock/core';
import { Chip, type ChipTone } from './Chip';
import type { LucideIcon } from 'lucide-react';

const ROUTES: Record<Route, { label: string; tone: ChipTone; icon: LucideIcon }> = {
  local: { label: 'On-device', tone: 'local', icon: Cpu },
  cloud: { label: 'Cloud, masked', tone: 'cloud', icon: Cloud },
  outbox: { label: 'Queued offline', tone: 'warn', icon: Inbox },
  blocked: { label: 'Blocked', tone: 'danger', icon: ShieldAlert },
};

export function RouteBadge({ route, fallback }: { route: Route; fallback?: boolean }) {
  const r = ROUTES[route];
  return (
    <Chip tone={r.tone} icon={r.icon}>
      {r.label}
      {fallback && <span className="opacity-70">(fallback)</span>}
    </Chip>
  );
}

export function ProtectionBadge({ level, compact }: { level: ProtectionLevel; compact?: boolean }) {
  const full = level === 'full';
  return (
    <Chip
      tone={full ? 'local' : 'warn'}
      icon={full ? ShieldCheck : Shield}
      title={
        full
          ? 'Gemini Nano runs on this device and finds names, health data and more, on top of the rules.'
          : 'No on-device model here: only rules mask data (IDs, phones, emails, common names). Review the masking before sending.'
      }
    >
      {compact ? (full ? 'Full' : 'Basic') : full ? 'Full protection' : 'Basic protection'}
    </Chip>
  );
}

export function TokenChip({ token, title }: { token: string; title?: string }) {
  return (
    <span
      title={title}
      className="mono-tabular inline-flex items-center rounded-md border border-local/30 bg-local-soft px-1.5 py-0.5 font-semibold text-inkwell"
    >
      {token.replace(/^\[|\]$/g, '')}
    </span>
  );
}
