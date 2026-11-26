// Side panel engine: the web app's Mask (on-device) -> Reason (router) -> Restore (on-device) flow
// (apps/web/src/lib/useAirlock.ts), without sign-in: the default team terms and Remote Config apply and no
// privacy receipt is written. Raw text stays in React memory only; the offline outbox stores masked payloads.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  analyze,
  maskAnalysis,
  run,
  flushOutbox,
  IdbOutboxStore,
  rehydrate,
  TokenVault,
  DEFAULT_CUSTOM_TERMS,
  type Analysis,
  type MaskedView,
  type OutboxItem,
  type RunOutput,
} from '@airlock/core';
import { localGenerate, makeCloudGenerate, nanoGenerate, type RemoteSettings } from '@airlock/core/firebase';

export type ForceRoute = 'auto' | 'local' | 'cloud';

const customTerms = DEFAULT_CUSTOM_TERMS;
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
}

const STATS_KEY = 'airlock.stats.v1';
function loadStats(): Stats {
  try {
    const s = JSON.parse(localStorage.getItem(STATS_KEY) || '{}');
    return { piiMasked: Number(s.piiMasked) || 0, cloudAvoided: Number(s.cloudAvoided) || 0 };
  } catch {
    return { piiMasked: 0, cloudAvoided: 0 };
  }
}

export function useAirlockPanel({
  settings,
  online,
  nanoAvailable,
}: {
  settings: RemoteSettings;
  online: boolean;
  nanoAvailable: boolean;
}) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [allow, setAllow] = useState<string[]>([]);
  const [masking, setMasking] = useState(false);
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<RunOutput | null>(null);
  const [queued, setQueued] = useState<OutboxItem[]>([]);
  const [flushed, setFlushed] = useState<FlushedAnswer[]>([]);
  const [stats, setStats] = useState<Stats>(loadStats);
  const runId = useRef(0);
  const types = settings.maskedEntityTypes;

  const cloudGenerate = useMemo(
    () => makeCloudGenerate(() => settings.cloudModel, () => settings.featureGrounding),
    [settings.cloudModel, settings.featureGrounding]
  );

  // `display` masks everything (so un-masked spans stay clickable); `masked` is what can leave the device.
  // Both share one vault, so a value keeps the same token in the view and in the payload.
  const views = useMemo(() => {
    if (!analysis) return null;
    const vault = new TokenVault();
    const display = maskAnalysis(analysis, [], vault);
    return { display, masked: maskAnalysis(analysis, allow, vault) };
  }, [analysis, allow]);
  const masked: MaskedView | null = views?.masked ?? null;

  useEffect(() => {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch {
      // Counters are a convenience; storage may be unavailable.
    }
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
    [types, nanoAvailable]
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
            surface: 'extension',
            allowValues: allow,
            forceRoute: force === 'auto' ? undefined : force,
          },
          { localGenerate: nanoAvailable ? localGenerate : undefined, cloudGenerate }
        );
        setOutput(out);
        if (out.receipt || out.outboxItem) {
          const items = masked.text.entities.length + masked.task.entities.length;
          setStats((s) => ({
            piiMasked: s.piiMasked + items,
            cloudAvoided: s.cloudAvoided + (out.decision.route === 'local' ? 1 : 0),
          }));
        }
        if (out.outboxItem) {
          await outbox.put(out.outboxItem);
          outboxVaults.set(out.outboxItem.id, masked.vault);
          refreshQueue();
        }
      } finally {
        setRunning(false);
      }
    },
    [analysis, masked, online, nanoAvailable, settings, allow, cloudGenerate, refreshQueue]
  );

  // Back online: send queued masked requests and restore the answers with the in-memory vaults.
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
        }
        if (answers.length) setFlushed((f) => [...answers, ...f]);
      } finally {
        flushing.current = false;
        refreshQueue();
      }
    })();
  }, [online, cloudGenerate, refreshQueue]);

  return {
    analysis,
    masked,
    display: views?.display ?? null,
    allow,
    masking,
    running,
    output,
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
