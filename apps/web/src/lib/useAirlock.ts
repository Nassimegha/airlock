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
  resolveSealMode,
  TokenVault,
  type Analysis,
  type EntityType,
  type FakeLocale,
  type FakeMapper,
  type MaskedView,
  type OutboxItem,
  type RunOutput,
  type SealMode,
} from '@airlock/core';
import { localGenerate, makeCloudGenerate, nanoGenerate } from '@airlock/core/firebase';
import { saveReceipt } from '@airlock/core/firestore';
import { useSession } from './session';

export type ForceRoute = 'auto' | 'local' | 'cloud';

/** How entities are sealed: opaque tokens (default) or realistic fake identities. */
export interface SealChoice {
  mode: SealMode;
  /** Mapper that creates and remembers fakes. The component owns it in a ref. */
  fakes?: FakeMapper;
  fakeLocale?: FakeLocale | (string & {}) | null;
}

const outbox = new IdbOutboxStore();
/**
 * Vaults (and fake mappers) of queued requests, kept in memory so answers can be
 * restored when the outbox flushes. Never persisted: originals stay in React memory.
 */
const outboxVaults = new Map<string, { vault: TokenVault; fakes?: FakeMapper }>();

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
  // Seal default: team policy > Remote Config > tokens. Follows live policy/RC
  // until the user picks explicitly (reseal), which wins from then on.
  const [seal, setSeal] = useState<SealChoice>(() => ({
    mode: resolveSealMode(policy.maskingMode, settings.fakeIdentityDefault),
  }));
  const sealTouched = useRef(false);
  useEffect(() => {
    if (sealTouched.current) return;
    const mode = resolveSealMode(policy.maskingMode, settings.fakeIdentityDefault);
    setSeal((s) => (s.mode === mode ? s : { mode }));
  }, [policy.maskingMode, settings.fakeIdentityDefault]);
  const [masking, setMasking] = useState(false);
  const [maskError, setMaskError] = useState<string | null>(null);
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
    () => makeCloudGenerate(() => settings.cloudModel, () => settings.featureGrounding, () => settings.killSwitchCloud),
    [settings.cloudModel, settings.featureGrounding, settings.killSwitchCloud]
  );

  // `display` masks everything (so un-masked spans stay clickable); `masked` is what is sent.
  // Both share one vault (and one fake mapper), so a value keeps the same token or fake
  // in the view and in the payload.
  const views = useMemo(() => {
    if (!analysis) return null;
    const vault = new TokenVault();
    const maskOpts = { sealMode: seal.mode, fakes: seal.fakes, fakeLocale: seal.fakeLocale };
    const display = maskAnalysis(analysis, [], vault, maskOpts);
    return { display, masked: maskAnalysis(analysis, allow, vault, maskOpts) };
  }, [analysis, allow, seal]);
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
      setMaskError(null);
      setOutput(null);
      try {
        const a = await analyze(text, task, {
          customTerms,
          types,
          locales,
          nanoGenerate: nanoAvailable ? nanoGenerate : undefined,
          nanoTimeoutMs: 45000,
          sealMode: seal.mode,
          fakes: seal.fakes,
          fakeLocale: seal.fakeLocale,
        });
        if (id !== runId.current) return;
        setAllow([]);
        setAnalysis(a);
      } catch (err) {
        if (id !== runId.current) return;
        setAnalysis(null);
        setMaskError(err instanceof Error ? err.message : String(err));
      } finally {
        if (id === runId.current) setMasking(false);
      }
    },
    [customTerms, types, locales, nanoAvailable, seal]
  );

  /** Switches tokens/fakes on the current analysis without re-running detection. */
  const reseal = useCallback((choice: SealChoice) => {
    sealTouched.current = true;
    setSeal(choice);
    setOutput(null);
  }, []);

  /** Cancels a running mask. The late result is discarded; nothing was sent. */
  const cancelMask = useCallback(() => {
    runId.current++;
    setMasking(false);
  }, []);

  const reset = useCallback(() => {
    runId.current++;
    setAnalysis(null);
    setAllow([]);
    setOutput(null);
    setMasking(false);
    setMaskError(null);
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
            sealMode: seal.mode,
            fakes: seal.mode === 'fakes' ? (masked.fakes ?? seal.fakes) : undefined,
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
          outboxVaults.set(out.outboxItem.id, {
            vault: masked.vault,
            ...(masked.fakes ? { fakes: masked.fakes } : {}),
          });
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
    [analysis, masked, online, nanoAvailable, settings, allow, seal, cloudGenerate, user, teamId, refreshQueue]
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
          const stored = outboxVaults.get(r.item.id);
          outboxVaults.delete(r.item.id);
          answers.push({
            id: r.item.id,
            answer: stored ? rehydrate(r.result.text, stored.vault, stored.fakes) : r.result.text,
            restored: !!stored,
          });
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
    sealMode: seal.mode,
    masking,
    maskError,
    running,
    output,
    receiptError,
    queued,
    flushed,
    stats,
    nanoAvailable,
    customTerms,
    cloudGenerate,
    mask,
    cancelMask,
    reseal,
    reset,
    toggleAllow,
    send,
  };
}
