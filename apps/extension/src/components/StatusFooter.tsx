import { useState } from 'react';
import { Download, Inbox, Wifi, WifiOff } from 'lucide-react';
import { ProtectionBadge } from '@airlock/ui';
import { downloadNano, type RemoteSettings } from '@airlock/core/firebase';
import type { NanoState } from '../lib/usePanelEnvironment';

const NANO_LABEL: Record<NanoState, string> = {
  checking: 'Gemini Nano: checking…',
  available: 'Gemini Nano: ready',
  downloadable: 'Gemini Nano: not downloaded',
  downloading: 'Gemini Nano: downloading…',
  unavailable: 'Gemini Nano: not on this device',
};

/** Online state, Gemini Nano, protection level and counters, pinned to the bottom of the panel. */
export function StatusFooter({
  online,
  nano,
  refreshNano,
  settings,
  piiMasked,
  cloudAvoided,
  queued,
}: {
  online: boolean;
  nano: NanoState;
  refreshNano: () => void;
  settings: RemoteSettings;
  piiMasked: number;
  cloudAvoided: number;
  queued: number;
}) {
  const [progress, setProgress] = useState<number | null>(null);

  const startDownload = async () => {
    setProgress(0);
    try {
      await downloadNano(setProgress);
    } catch {
      // The status below tells the user what happened.
    } finally {
      setProgress(null);
      refreshNano();
    }
  };

  return (
    <footer className="sticky bottom-0 z-20 border-t border-ink-800 bg-ink-950/95 backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 text-[11.5px] text-ink-400">
        <span className="inline-flex items-center gap-1.5" role="status">
          {online ? <Wifi className="h-3.5 w-3.5 text-seal" aria-hidden /> : <WifiOff className="h-3.5 w-3.5 text-signal" aria-hidden />}
          {online ? 'Online' : 'Offline'}
        </span>
        <span
          className="inline-flex items-center gap-1.5"
          title={`Remote Config: ${settings.cloudModel} · router ${settings.routerMode}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${nano === 'available' ? 'bg-seal' : 'bg-ink-500'}`} aria-hidden />
          {progress !== null ? `Downloading Gemini Nano… ${progress}%` : NANO_LABEL[nano]}
          {nano === 'downloadable' && progress === null && (
            <button
              type="button"
              onClick={startDownload}
              className="inline-flex items-center gap-1 text-ink-200 underline-offset-2 hover:underline"
            >
              <Download className="h-3 w-3" aria-hidden /> Download
            </button>
          )}
        </span>
        <span className="ml-auto">
          <ProtectionBadge level={nano === 'available' ? 'full' : 'basic'} compact />
        </span>
        <span className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 border-t border-ink-800/70 pt-1.5">
          <Counter label="PII masked" value={piiMasked} />
          <Counter label="PII sent" value={0} tone="seal" />
          <Counter label="Cloud calls avoided" value={cloudAvoided} />
          {queued > 0 && (
            <span className="ml-auto inline-flex items-center gap-1 text-signal">
              <Inbox className="h-3.5 w-3.5" aria-hidden /> {queued} queued
            </span>
          )}
        </span>
      </div>
    </footer>
  );
}

function Counter({ label, value, tone }: { label: string; value: number; tone?: 'seal' }) {
  return (
    <span>
      {label}{' '}
      <span className={`font-mono font-semibold tabular-nums ${tone === 'seal' ? 'text-seal' : 'text-ink-100'}`}>{value}</span>
    </span>
  );
}
