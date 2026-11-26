import { Check, CloudOff, Cpu, RefreshCw, ShieldAlert, ShieldCheck, Users, Wifi, WifiOff } from 'lucide-react';
import type { ProtectionLevel } from '@airlock/core';
import { Icon } from './Icon';

export type NanoStatus = 'ready' | 'missing' | 'checking';

/**
 * Sticky single-line status bar: connectivity, on-device model, protection level, live
 * Remote Config indicator and team name. Truncates with ellipsis on narrow widths and
 * never wraps. Every state pairs an icon with words, never color alone.
 */
export function StatusBar({
  online,
  nano,
  protection,
  configLive,
  teamName,
  enableFullHref,
}: {
  online: boolean;
  nano: NanoStatus;
  protection: ProtectionLevel;
  configLive: boolean;
  teamName?: string;
  enableFullHref?: string;
}) {
  const nanoLabel = nano === 'ready' ? 'Nano on-device' : nano === 'checking' ? 'Checking Nano' : 'No Nano';
  return (
    <div
      role="status"
      aria-label="Service status"
      className="flex min-h-touch items-center gap-4 overflow-hidden whitespace-nowrap border-t border-inkwell/10 bg-paper-elev/90 px-4 text-xs text-inkwell-soft backdrop-blur"
    >
      <span className="inline-flex shrink-0 items-center gap-1.5">
        <Icon icon={online ? Wifi : WifiOff} size="xs" />
        {online ? 'Online' : 'Offline'}
      </span>
      <span className="inline-flex shrink-0 items-center gap-1.5" title={nano === 'missing' ? 'Rules still mask IDs, phones, emails and cards.' : undefined}>
        <Icon icon={nano === 'missing' ? CloudOff : Cpu} size="xs" />
        {nanoLabel}
      </span>
      <span className="inline-flex shrink-0 items-center gap-1.5">
        <Icon icon={protection === 'full' ? ShieldCheck : ShieldAlert} size="xs" />
        {protection === 'full' ? 'Full protection' : 'Basic protection'}
        {protection === 'basic' && enableFullHref ? (
          <a href={enableFullHref} className="underline decoration-local/60 underline-offset-2 hover:text-inkwell">
            How to enable Full
          </a>
        ) : null}
      </span>
      <span className="hidden shrink-0 items-center gap-1.5 sm:inline-flex" title="App settings update live, without reloading.">
        <Icon icon={configLive ? RefreshCw : Check} size="xs" />
        {configLive ? 'Settings live' : 'Settings cached'}
      </span>
      {teamName ? (
        <span className="ml-auto inline-flex min-w-0 items-center gap-1.5">
          <Icon icon={Users} size="xs" />
          <span className="truncate">{teamName}</span>
        </span>
      ) : null}
    </div>
  );
}
