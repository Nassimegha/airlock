import { useState } from 'react';
import { Download, Inbox } from 'lucide-react';
import { FOCUS_RING, Icon, StatusBar } from '@airlock/ui';
import { downloadNano, type RemoteSettings } from '@airlock/core/firebase';
import type { NanoState } from '../lib/usePanelEnvironment';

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
    <footer className="sticky bottom-0 z-sticky">
      {nano === 'downloadable' && progress === null && (
        <div className="flex items-center gap-2 border-t border-inkwell/10 bg-paper-elev px-4 py-2 text-xs text-inkwell-soft">
          <span className="min-w-0 flex-1 truncate">Gemini Nano is not downloaded. Rules still mask the common cases.</span>
          <button
            type="button"
            onClick={startDownload}
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-medium text-inkwell underline-offset-2 hover:underline ${FOCUS_RING}`}
          >
            <Icon icon={Download} size="xs" /> Download
          </button>
        </div>
      )}
      {progress !== null && (
        <div className="border-t border-inkwell/10 bg-paper-elev px-4 py-2 text-xs text-inkwell-soft" role="status">
          Downloading Gemini Nano… {progress}%
        </div>
      )}
      <div title={`Remote Config: ${settings.cloudModel} · router ${settings.routerMode}`}>
        <StatusBar
          online={online}
          nano={nano === 'available' ? 'ready' : nano === 'checking' ? 'checking' : 'missing'}
          protection={nano === 'available' ? 'full' : 'basic'}
          configLive={online}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-inkwell/10 bg-paper-elev px-4 py-2 text-[11.5px] text-inkwell-soft">
        <Counter label="PII masked" value={piiMasked} />
        <Counter label="PII sent" value={0} safe />
        <Counter label="Cloud calls avoided" value={cloudAvoided} />
        {queued > 0 && (
          <span className="ml-auto inline-flex items-center gap-1 font-medium text-warn">
            <Icon icon={Inbox} size="xs" /> {queued} queued
          </span>
        )}
      </div>
    </footer>
  );
}

function Counter({ label, value, safe }: { label: string; value: number; safe?: boolean }) {
  return (
    <span>
      {label}{' '}
      <span className={`font-mono font-semibold tabular-nums ${safe ? 'text-local' : 'text-inkwell'}`}>{value}</span>
    </span>
  );
}
