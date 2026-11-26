// React hooks around Firebase: network, Nano, Remote Config, team, policy, receipts.
import { useEffect, useState } from 'react';
import { getNanoStatus, watchRemoteSettings, readRemoteSettings, type NanoStatus, type RemoteSettings } from '@airlock/core/firebase';
import { ensureUserTeam, watchPolicy, watchReceipts } from '@airlock/core/firestore';
import {
  DEFAULT_BLOCK_THRESHOLD,
  DEFAULT_CUSTOM_TERMS,
  DEFAULT_MASKED_TYPES,
  DEFAULT_MASKING_MODE,
  type PrivacyReceipt,
  type TeamPolicy,
} from '@airlock/core';
import type { User } from '@airlock/core/auth';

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

export function useNanoStatus(): { status: NanoStatus | 'checking'; refresh: () => void } {
  const [status, setStatus] = useState<NanoStatus | 'checking'>('checking');
  const refresh = () => {
    getNanoStatus().then(setStatus);
  };
  useEffect(refresh, []);
  return { status, refresh };
}

export function useRemoteSettings(): RemoteSettings {
  const [settings, setSettings] = useState<RemoteSettings>(readRemoteSettings);
  useEffect(() => watchRemoteSettings(setSettings), []);
  return settings;
}

/** The signed-in user's team id (a demo team is created on first sign-in). */
export function useTeam(user: User | null): { teamId: string | null; error: string | null } {
  const [teamId, setTeamId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setTeamId(null);
    setError(null);
    if (!user) return;
    let alive = true;
    ensureUserTeam(user.uid)
      .then((id) => alive && setTeamId(id))
      .catch((err) => alive && setError(err instanceof Error ? err.message : String(err)));
    return () => {
      alive = false;
    };
  }, [user]);
  return { teamId, error };
}

export const DEFAULT_POLICY: Omit<TeamPolicy, 'id'> = {
  name: 'Default policy',
  customTerms: DEFAULT_CUSTOM_TERMS,
  entityTypes: DEFAULT_MASKED_TYPES,
  scoreThreshold: DEFAULT_BLOCK_THRESHOLD,
  maskingMode: DEFAULT_MASKING_MODE,
  updatedAt: null,
  updatedBy: '',
};

/** Live team policy (falls back to the default policy when signed out). */
export function usePolicy(teamId: string | null): { policy: Omit<TeamPolicy, 'id'>; live: boolean } {
  const [policy, setPolicy] = useState<Omit<TeamPolicy, 'id'>>(DEFAULT_POLICY);
  const [live, setLive] = useState(false);
  useEffect(() => {
    setLive(false);
    if (!teamId) {
      setPolicy(DEFAULT_POLICY);
      return;
    }
    return watchPolicy(
      teamId,
      (p) => {
        if (p) setPolicy({ ...DEFAULT_POLICY, ...p });
        setLive(true);
      },
      (code) => console.warn('Policy listener error:', code)
    );
  }, [teamId]);
  return { policy, live };
}

export type ReceiptRow = Omit<PrivacyReceipt, 'id'> & { id: string; demo?: boolean };

/** Live list of the last 50 privacy receipts of the team. */
export function useReceipts(teamId: string | null): { receipts: ReceiptRow[]; loading: boolean } {
  const [receipts, setReceipts] = useState<ReceiptRow[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setReceipts([]);
    if (!teamId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    return watchReceipts(
      teamId,
      (rows) => {
        setReceipts(rows);
        setLoading(false);
      },
      (code) => {
        console.warn('Receipts listener error:', code);
        setLoading(false);
      }
    );
  }, [teamId]);
  return { receipts, loading };
}
