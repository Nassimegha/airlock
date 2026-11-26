// Workspace engine: Mask (on-device) -> Reason (router) -> Restore (on-device), plus the offline outbox.
// Raw text stays in React memory only: it is never written to storage, logs or Firestore.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  analyze,
  maskAnalysis,
  run,
  flushOutbox,
  IdbOutboxStore,
  rehydrate,
  TokenVault,
  type Analysis,
  type EntityType,
  type MaskedView,
  type OutboxItem,
  type RunOutput,
} from '@airlock/core';
import { localGenerate, makeCloudGenerate, nanoGenerate } from '@airlock/core/firebase';
import { saveReceipt } from '@airlock/core/firestore';
import { useSession } from './session';

export type ForceRoute = 'auto' | 'local' | 'cloud';

const outbox = new IdbOutboxStore();
/** Vaults of queued requests, kept in memory so answers can be restored when the outbox flushes. */
const outboxVaults = new Map<string, TokenVault>();

export interface FlushedAnswer {
  id: string;
  answer: string;
  restored: boolean;
}

interface Stats {
  piiMasked: number;
  cloudAvoided: number;
  piiSent: 0;
}

const STATS_KEY = 'airlock.stats.v1';
const loadStats = (): Stats => {
  try {
    const s = JSON.parse(localStorage.getItem(STATS_KEY) || '{}');
    return { piiMasked: Number(s.piiMasked) || 0, cloudAvoided: Number(s.cloudAvoided) || 0, piiSent: 0 };
  } catch {
    return { piiMasked: 0, cloudAvoided: 0, piiSent: 0 };
  }
};

export function useAirlock() {
  const { settings, policy, online, nano, user, teamId } = useSession();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [allow, setAllow] = useState<string[]>([]);
  const [masking, setMasking] = useState(false);
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<RunOutput | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [queued, setQueued] = useState<OutboxItem[]>([]);
  const [flushed, setFlushed] = useState<FlushedAnswer[]>([]);
  const [stats, setStats] = useState<Stats>(loadStats);
  const runId = useRef(0);

  const nanoAvailable = nano === 'available';
  const types: EntityType[] = policy.entityTypes?.length ? policy.entityTypes : settings.maskedEntityTypes;
  const customTerms = policy.customTerms ?? [];
  const locales = policy.locales;

  const cloudGenerate = useMemo(
    () => makeCloudGenerate(() => settings.cloudModel, () => settings.featureGrounding),
    [settings.cloudModel, settings.featureGrounding]
  );

  // `display` masks everything (so un-masked spans stay clickable); `masked` is what is sent.
  // Both share one vault, so a value keeps the same token in the view and in the payload.
  const views = useMemo(() => {
    if (!analysis) return null;
    const vault = new TokenVault();
    const display = maskAnalysis(analysis, [], vault);
    return { display, masked: maskAnalysis(analysis, allow, vault) };
  }, [analysis, allow]);
  const masked: MaskedView | null = views?.masked ?? null;

  useEffect(() => {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  }, [stats]);

  const refreshQueue = useCallback(() => {
    outbox.getAll().then(setQueued).catch(() => setQueued([]));
  }, []);
  useEffect(refreshQueue, [refreshQueue]);

  const mask = useCallback(
    async (text: string, task: string) => {
      const id = ++runId.current;
      setMasking(true);
      setOutput(null);
      try {
        const a = await analyze(text, task, {
          customTerms,
          types,
          locales,
          nanoGenerate: nanoAvailable ? nanoGenerate : undefined,
          nanoTimeoutMs: 45000,
        });
        if (id !== runId.current) return;
        setAllow([]);
        setAnalysis(a);
      } finally {
        if (id === runId.current) setMasking(false);
      }
    },
    [customTerms, types, locales, nanoAvailable]
  );

  const reset = useCallback(() => {
    runId.current++;
    setAnalysis(null);
    setAllow([]);
    setOutput(null);
    setMasking(false);
  }, []);

  const toggleAllow = useCallback((value: string) => {
    const v = value.toLowerCase().trim();
    setAllow((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]));
    setOutput(null);
  }, []);

  const send = useCallback(
    async (force: ForceRoute) => {
      if (!analysis || !masked) return;
      setRunning(true);
      setReceiptError(null);
      try {
        const out = await run(
          {
            analysis,
            masked,
            online,
            nanoAvailable,
            routerMode: settings.routerMode,
            outboxEnabled: settings.featureOutbox,
            cloudModel: settings.cloudModel,
            surface: 'web',
            allowValues: allow,
            forceRoute: force === 'auto' ? undefined : force,
          },
          { localGenerate: nanoAvailable ? localGenerate : undefined, cloudGenerate }
        );
        setOutput(out);
        const items = masked.text.entities.length + masked.task.entities.length;
        if (out.receipt || out.outboxItem) {
          setStats((s) => ({
            ...s,
            piiMasked: s.piiMasked + items,
            cloudAvoided: s.cloudAvoided + (out.decision.route === 'local' ? 1 : 0),
          }));
        }
        if (out.outboxItem) {
          await outbox.put(out.outboxItem);
          outboxVaults.set(out.outboxItem.id, masked.vault);
          refreshQueue();
        }
        if (out.receipt && user && teamId) {
          saveReceipt(teamId, user.uid, out.receipt).catch((err) =>
            setReceiptError(err instanceof Error ? err.message : String(err))
          );
        }
      } finally {
        setRunning(false);
      }
    },
    [analysis, masked, online, nanoAvailable, settings, allow, cloudGenerate, user, teamId, refreshQueue]
  );

  // Back online: send queued masked requests, restore answers with the in-memory vault.
  const flushing = useRef(false);
  useEffect(() => {
    if (!online || flushing.current) return;
    flushing.current = true;
    (async () => {
      try {
        const pending = await outbox.getAll().catch(() => []);
        if (!pending.length) return;
        const results = await flushOutbox(outbox, cloudGenerate, { customTerms });
        const answers: FlushedAnswer[] = [];
        for (const r of results) {
          if (!r.result) continue;
          const vault = outboxVaults.get(r.item.id);
          outboxVaults.delete(r.item.id);
          answers.push({ id: r.item.id, answer: vault ? rehydrate(r.result.text, vault) : r.result.text, restored: !!vault });
          if (user && teamId) {
            saveReceipt(teamId, user.uid, {
              surface: r.item.surface,
              route: 'cloud',
              entityCounts: r.item.entityCounts,
              piiSent: 0,
              payloadSha256: r.item.payloadSha256,
              latencyMs: Date.now() - r.item.createdAt,
              protectionLevel: r.item.protectionLevel,
              model: r.item.cloudModel,
              grounded: !!r.result.grounded,
              queuedOffline: true,
            }).catch(() => {});
          }
        }
        if (answers.length) setFlushed((f) => [...answers, ...f]);
      } finally {
        flushing.current = false;
        refreshQueue();
      }
    })();
  }, [online, cloudGenerate, customTerms, user, teamId, refreshQueue]);

  return {
    analysis,
    masked,
    display: views?.display ?? null,
    allow,
    masking,
    running,
    output,
    receiptError,
    queued,
    flushed,
    stats,
    nanoAvailable,
    customTerms,
    mask,
    reset,
    toggleAllow,
    send,
  };
}
