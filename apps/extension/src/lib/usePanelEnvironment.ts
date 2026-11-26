// Network, Gemini Nano and Remote Config state for the side panel (same hooks as the web app, no Firestore).
import { useCallback, useEffect, useState } from 'react';
import {
  getNanoStatus,
  readRemoteSettings,
  watchRemoteSettings,
  type NanoStatus,
  type RemoteSettings,
} from '@airlock/core/firebase';

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export type NanoState = NanoStatus | 'checking';

export function useNanoStatus(): { status: NanoState; refresh: () => void } {
  const [status, setStatus] = useState<NanoState>('checking');
  const refresh = useCallback(() => {
    getNanoStatus().then(setStatus);
  }, []);
  useEffect(refresh, [refresh]);
  return { status, refresh };
}

/** Remote Config (cloud model, router mode, masked types, outbox, grounding), live-updated. */
export function useRemoteSettings(): RemoteSettings {
  const [settings, setSettings] = useState<RemoteSettings>(readRemoteSettings);
  useEffect(() => watchRemoteSettings(setSettings), []);
  return settings;
}
