import { useState } from 'react';
import { Download, Inbox, Wifi, WifiOff } from 'lucide-react';
import { ProtectionBadge } from '@airlock/ui';
import { downloadNano } from '@airlock/core/firebase';
import { useSession } from '../lib/session';

const NANO_LABEL: Record<string, string> = {
  checking: 'Gemini Nano: checking…',
  available: 'Gemini Nano: ready',
  downloadable: 'Gemini Nano: not downloaded',
  downloading: 'Gemini Nano: downloading…',
  unavailable: 'Gemini Nano: not on this device',
};

function Dot({ ok }: { ok: boolean }) {
  return <span className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-seal' : 'bg-ink-500'}`} aria-hidden />;
}

export default function StatusBar({
  piiMasked,
  cloudAvoided,
  queued,
}: {
  piiMasked: number;
  cloudAvoided: number;
  queued: number;
}) {
  const { online, nano, refreshNano, settings } = useSession();
  const [progress, setProgress] = useState<number | null>(null);

  const startDownload = async () => {
    setProgress(0);
    try {
      await downloadNano(setProgress);
    } finally {
      setProgress(null);
      refreshNano();
    }
  };

  return (
    <footer className="z-20 sm:sticky sm:bottom-0 border-t border-ink-800 bg-ink-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 text-xs text-ink-400 sm:px-6">
        <span className="inline-flex items-center gap-1.5" role="status">
          {online ? <Wifi className="h-3.5 w-3.5 text-seal" aria-hidden /> : <WifiOff className="h-3.5 w-3.5 text-signal" aria-hidden />}
          {online ? 'Online' : 'Offline'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Dot ok={nano === 'available'} />
          {progress !== null ? `Downloading Gemini Nano… ${progress}%` : NANO_LABEL[nano]}
          {nano === 'downloadable' && progress === null && (
            <button type="button" onClick={startDownload} className="ml-1 inline-flex items-center gap-1 text-ink-200 underline-offset-2 hover:underline">
              <Download className="h-3 w-3" aria-hidden /> Download
            </button>
          )}
        </span>
        <ProtectionBadge level={nano === 'available' ? 'full' : 'basic'} />
        <span className="hidden font-mono text-[11px] text-ink-500 md:inline" title="Remote Config: cloud_model / router_mode">
          {settings.cloudModel} · {settings.routerMode}
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1">
          {queued > 0 && (
            <span className="inline-flex items-center gap-1 text-signal">
              <Inbox className="h-3.5 w-3.5" aria-hidden /> {queued} queued
            </span>
          )}
          <Counter label="PII masked" value={piiMasked} />
          <Counter label="PII sent" value={0} tone="seal" />
          <Counter label="Cloud calls avoided" value={cloudAvoided} />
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
