// Live detection for the highlight editor: fast rule pass while typing, slower on-device
// model pass when Nano is available. Rules run fully on-device with no model; the Nano pass
// sends raw text only to an ONLY_ON_DEVICE generate function (allowed by the HARD RULE).
// Both passes fail soft: rules fall back to no highlights, Nano falls back to rules only.
import { useEffect, useRef, useState } from 'react';
import {
  detectRegex,
  nanoDetect,
  resolveOverlaps,
  type Detection,
  type DetectOptions,
  type GenerateFn,
} from '@airlock/core';

export interface LiveDetectOptions extends DetectOptions {
  /** ONLY_ON_DEVICE generate function. When missing, only rules run (Basic). */
  nanoGenerate?: GenerateFn;
  nanoTimeoutMs?: number;
  /** Texts longer than this skip the Nano pass (rules still run). */
  nanoMaxChars?: number;
}

export interface LiveDetectResult {
  detections: Detection[];
  /** True while the debounced rule pass is pending. */
  rulePending: boolean;
  /** True while the debounced Nano pass is running. */
  nanoPending: boolean;
  /** True when Nano contributed to the current detections. */
  nanoUsed: boolean;
}

const RULE_DEBOUNCE_MS = 150;
const NANO_DEBOUNCE_MS = 600;
const NANO_MIN_CHARS = 24;

export function useLiveDetections(text: string, opts: LiveDetectOptions): LiveDetectResult {
  const { nanoGenerate, nanoTimeoutMs, nanoMaxChars = 4000, customTerms, types, locales } = opts;
  const [detections, setDetections] = useState<Detection[]>([]);
  const [rulePending, setRulePending] = useState(false);
  const [nanoPending, setNanoPending] = useState(false);
  const [nanoUsed, setNanoUsed] = useState(false);
  const rulesRef = useRef<Detection[]>([]);
  const ruleSeq = useRef(0);
  const nanoSeq = useRef(0);

  // Fast rule pass, debounced 150 ms.
  useEffect(() => {
    const id = ++ruleSeq.current;
    if (!text.trim()) {
      rulesRef.current = [];
      setDetections([]);
      setRulePending(false);
      return;
    }
    setRulePending(true);
    const t = window.setTimeout(() => {
      let rules: Detection[] = [];
      try {
        rules = detectRegex(text, { customTerms, types, locales });
      } catch {
        rules = [];
      }
      if (id !== ruleSeq.current) return;
      rulesRef.current = rules;
      setRulePending(false);
      // Rules replace the visible set; the Nano pass merges its results in later.
      setDetections(rules);
      setNanoUsed(false);
    }, RULE_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [text, customTerms, types, locales]);

  // Slower Nano pass, debounced 600 ms. Merges with the latest rules.
  useEffect(() => {
    const id = ++nanoSeq.current;
    const trimmed = text.trim();
    if (!nanoGenerate || trimmed.length < NANO_MIN_CHARS || text.length > nanoMaxChars) {
      setNanoPending(false);
      return;
    }
    setNanoPending(true);
    const snapshot = text;
    const t = window.setTimeout(() => {
      (async () => {
        try {
          const found = await nanoDetect(snapshot, nanoGenerate, { customTerms, timeoutMs: nanoTimeoutMs });
          if (id !== nanoSeq.current) return;
          const merged = resolveOverlaps(snapshot, [...rulesRef.current, ...found]);
          setDetections(merged);
          setNanoUsed(found.length > 0);
        } catch {
          // Nano failed: keep the rule results, silently (Basic protection still holds).
        } finally {
          if (id === nanoSeq.current) setNanoPending(false);
        }
      })();
    }, NANO_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [text, nanoGenerate, nanoTimeoutMs, nanoMaxChars, customTerms]);

  return { detections, rulePending, nanoPending, nanoUsed };
}
