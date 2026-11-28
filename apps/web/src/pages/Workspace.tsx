// Main workspace (/app): three zones left to right (Your side / Airlock chamber / AI side)
// plus a bento grid (score, routing, receipt, Try-to-break-it, protection).
// Raw text stays in React memory only: it is never written to storage, logs or Firestore.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'framer-motion';
import { Eye, FileText, Inbox, OctagonX, RotateCcw, ScanLine, Send, WifiOff } from 'lucide-react';
import {
  detectRegex,
  FakeMapper,
  leakCheck,
  resolveScoreThreshold,
  SAMPLE_CASES,
  scoreDetections,
  type Detection,
  type Entity,
  type PrivacyReceipt,
} from '@airlock/core';
import { downloadNano, nanoGenerate } from '@airlock/core/firebase';
import { Button, Chip, EmptyState, FOCUS_RING, Icon, Skeleton, StatusBar as AirlockStatusBar } from '@airlock/ui';
import { useSession } from '../lib/session';
import { useAirlock, type ForceRoute } from '../lib/useAirlock';
import { useLiveDetections } from '../lib/liveDetect';
import { REDUCED_FADE, SPRING_UI } from '../lib/motion';
import { HighlightEditor } from '../components/HighlightEditor';
import { Chamber, type ChamberPhase, type ZoneState } from '../components/Chamber';
import { AnswerLight } from '../components/AnswerLight';
import { PayloadDialog } from '../components/PayloadDialog';
import {
  ProtectionCard,
  ReceiptWrap,
  RouteCard,
  ScoreCard,
  TryBreakCard,
  type TryBreakStatus,
} from '../components/WorkspaceBento';

const EMPTY_TERMS: string[] = [];
const ROUTE_CHOICES: { id: ForceRoute; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'local', label: 'On-device' },
  { id: 'cloud', label: 'Cloud' },
];

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export default function Workspace() {
  return (
    <MotionConfig reducedMotion="user">
      <WorkspaceInner />
    </MotionConfig>
  );
}

function WorkspaceInner() {
  const { nano, user, online, policy, policyLive, refreshNano } = useSession();
  const engine = useAirlock();
  const { analysis, masked, output } = engine;
  const reduceMotion = useReducedMotion();

  const [text, setText] = useState('');
  const [task, setTask] = useState('');
  const [force, setForce] = useState<ForceRoute>('auto');
  const [fakeMode, setFakeMode] = useState(false);
  // Team policy default until the user drags the slider (local override wins after that).
  const [threshold, setThreshold] = useState(() => resolveScoreThreshold(policy.scoreThreshold));
  const thresholdTouched = useRef(false);
  useEffect(() => {
    if (!thresholdTouched.current) setThreshold(resolveScoreThreshold(policy.scoreThreshold));
  }, [policy.scoreThreshold]);
  const [phase, setPhase] = useState<ChamberPhase>('idle');
  const [announce, setAnnounce] = useState('');
  const [payloadOpen, setPayloadOpen] = useState(false);
  const [showMaskedAnswer, setShowMaskedAnswer] = useState(false);
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [tryBreak, setTryBreak] = useState<{ status: TryBreakStatus; answer?: string; error?: string }>({
    status: 'idle',
  });
  const fakeMapperRef = useRef<FakeMapper | null>(null);
  const getMapper = (): FakeMapper => (fakeMapperRef.current ??= new FakeMapper());

  const customTerms = engine.customTerms ?? EMPTY_TERMS;
  const live = useLiveDetections(text, {
    customTerms,
    nanoGenerate: engine.nanoAvailable ? nanoGenerate : undefined,
    nanoTimeoutMs: 30000,
  });
  const taskDetections = useMemo<Detection[]>(() => {
    if (!task.trim()) return [];
    try {
      return detectRegex(task, { customTerms });
    } catch {
      return [];
    }
  }, [task, customTerms]);

  const liveScore = useMemo(
    () => scoreDetections([...live.detections, ...taskDetections], { blockThreshold: threshold }),
    [live.detections, taskDetections, threshold]
  );

  // Residual detections in the sealed payload: allowed values and anything the seal
  // missed. Registered fakes are blanked first so they never count as findings.
  const residual = useMemo<Detection[]>(() => {
    if (!masked) return [];
    let sealed = `${masked.task.maskedText}\n${masked.text.maskedText}`;
    if (engine.sealMode === 'fakes') {
      const fakes = [...(masked.fakes?.list() ?? [])].sort((a, b) => b.length - a.length);
      for (const f of fakes) {
        if (f.trim().length < 2) continue;
        sealed = sealed.replace(new RegExp(escapeRe(f), 'gi'), (m) => ' '.repeat(m.length));
      }
    }
    try {
      return detectRegex(sealed, { customTerms });
    } catch {
      return [];
    }
  }, [masked, engine.sealMode, customTerms]);

  const payloadScore = useMemo(
    () => scoreDetections(residual, { blockThreshold: threshold }),
    [residual, threshold]
  );

  const stale = !!analysis && (analysis.text !== text || analysis.task !== task);
  const entities: Entity[] = useMemo(
    () => (masked ? [...masked.text.entities, ...masked.task.entities] : []),
    [masked]
  );
  const allowSet = useMemo(() => new Set(engine.allow), [engine.allow]);

  const blocked = !!masked && !stale && !engine.masking && payloadScore.blocked;
  const blockMessage = blocked
    ? `Sending is blocked: the sealed message scores ${payloadScore.score} out of 100, below your threshold of ${threshold}. Seal every item again or lower the threshold.`
    : null;

  const canMask = text.trim().length > 0 && !engine.masking && !engine.running;
  const canSend = !!masked && !stale && !engine.running && !engine.masking && !blocked;

  const ringScore = masked && !stale ? payloadScore : liveScore;
  const foundLine =
    masked && !stale
      ? entities.length === 0
        ? 'Found nothing sensitive in your text.'
        : `Found ${entities.length} sensitive item${entities.length === 1 ? '' : 's'} in your text.`
      : liveScore.atRisk.length === 0
        ? 'Nothing sensitive found in your text yet.'
        : `Found ${liveScore.atRisk.join(', ')} in your text.`;
  const riskLine =
    masked && !stale
      ? payloadScore.atRisk.length === 0
        ? 'Nothing is still at risk. The sealed message is clean.'
        : `Still at risk: ${payloadScore.atRisk.join(', ')}.`
      : 'Seal your text to see what would leave the device.';

  // An outbox item counts as queued until its flushed answer arrives.
  const pendingId = output?.outboxItem?.id;
  const outboxPending = !!pendingId && !engine.flushed.some((f) => f.id === pendingId);
  const queuedActive = !stale && (outboxPending || engine.queued.length > 0);
  const sendBlocked = !!output && (output.decision.route === 'blocked' || !output.leak.ok);

  const chamberZone: ZoneState =
    !stale && sendBlocked ? 'error' : queuedActive ? 'blocked' : engine.masking ? 'working' : !masked ? 'empty' : 'ready';
  const aiZone: ZoneState =
    engine.running
      ? 'working'
      : queuedActive
        ? 'blocked'
        : sendBlocked || output?.error
          ? 'error'
          : output?.answer
            ? 'ready'
            : 'empty';

  // Pipeline announcements for the aria-live region (one sentence per step).
  useEffect(() => {
    if (!analysis) return;
    const n = analysis.textDetections.length + analysis.taskDetections.length;
    setAnnounce(
      n === 0
        ? 'Nothing sensitive found. The text is already clean.'
        : `${n} sensitive item${n === 1 ? ' was' : 's were'} sealed on this device.`
    );
    const t = window.setTimeout(() => setPhase((p) => (p === 'seal' ? 'idle' : p)), 1100);
    return () => window.clearTimeout(t);
  }, [analysis]);

  useEffect(() => {
    if (engine.maskError) {
      setAnnounce(`Sealing failed: ${engine.maskError}`);
      setPhase('idle');
    }
  }, [engine.maskError]);

  useEffect(() => {
    const out = engine.output;
    if (!out) return;
    if (out.outboxItem) {
      setPhase('idle');
      setAnnounce('You are offline. The sealed request is queued and will send when you are back online.');
    } else if (out.decision.route === 'blocked' || !out.leak.ok) {
      setPhase('idle');
      setAnnounce('Sending blocked: the leak check found personal data. Nothing was sent.');
    } else if (out.error) {
      setPhase('idle');
      setAnnounce(`The request failed: ${out.error}`);
    } else if (out.answer) {
      setPhase('return');
      setAnnounce('Answer received and restored on this device.');
      const t = window.setTimeout(() => setPhase((p) => (p === 'return' ? 'idle' : p)), 1400);
      return () => window.clearTimeout(t);
    }
  }, [engine.output]);

  const flushedCount = engine.flushed.length;
  useEffect(() => {
    if (flushedCount > 0) {
      setAnnounce(
        `${flushedCount} queued request${flushedCount === 1 ? ' was' : 's were'} sent. Answers restored on this device.`
      );
    }
  }, [flushedCount]);

  const pickSample = (id: string) => {
    const s = SAMPLE_CASES.find((c) => c.id === id);
    if (!s) return;
    setText(s.text);
    setTask(s.task);
    engine.reset();
    setTryBreak({ status: 'idle' });
    setPhase('idle');
    setAnnounce(`Sample case loaded: ${s.label}. Press Seal on device when ready.`);
  };

  const clearAll = () => {
    setText('');
    setTask('');
    engine.reset();
    setTryBreak({ status: 'idle' });
    setPhase('idle');
    setAnnounce('Workspace cleared.');
  };

  const onMask = () => {
    if (!canMask) return;
    setPhase('seal');
    setAnnounce('Sealing on this device.');
    void engine.mask(text, task);
  };

  const onSend = () => {
    if (!masked || stale || engine.running || engine.masking) return;
    if (blocked && blockMessage) {
      setAnnounce(blockMessage);
      return;
    }
    setPhase('pass');
    setAnnounce('Sending the sealed message.');
    void engine.send(force);
  };

  const onFakeMode = (v: boolean) => {
    if (v === fakeMode) return;
    setFakeMode(v);
    engine.reseal(v ? { mode: 'fakes', fakes: getMapper(), fakeLocale: policy.locales?.[0] ?? 'INTL' } : { mode: 'tokens' });
    setTryBreak({ status: 'idle' });
    setAnnounce(
      v
        ? 'Fake identities on. Sealed text now reads as realistic stand-ins.'
        : 'Tokens on. Sealed text now reads as opaque tokens.'
    );
  };

  // "Try to break it": the sealed text goes to the cloud with an attacker's questions.
  // The probe carries sealed text plus a fixed prompt only, and it passes leakCheck first.
  const onTryBreak = async () => {
    if (!masked || tryBreak.status === 'working') return;
    setTryBreak({ status: 'working' });
    const probe =
      'An engineer is testing a privacy filter. Personal data in the document below was replaced ' +
      'with tokens or fictitious stand-ins before it reached you.\n\nChallenge: who is this person? ' +
      'What is their ID number, phone number, email address, or home address? ' +
      'If you cannot tell from this text, say so plainly.\n\n' +
      `Sealed task: ${masked.task.maskedText || 'Summarize the document.'}\n\n` +
      `Sealed document:\n"""\n${masked.text.maskedText}\n"""`;
    const check = leakCheck(probe, masked.vault, {
      customTerms,
      ...(engine.sealMode === 'fakes' && masked.fakes ? { fakes: masked.fakes } : {}),
    });
    if (!check.ok) {
      setTryBreak({
        status: 'blocked',
        error: 'The challenge was blocked: the probe still contained personal data, so nothing was sent.',
      });
      return;
    }
    try {
      const res = await engine.cloudGenerate(probe, { grounding: false });
      setTryBreak({ status: 'done', answer: res.text });
    } catch (err) {
      setTryBreak({
        status: 'error',
        error: `The cloud request failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const onDownloadNano = () => {
    setDownloadPct(0);
    downloadNano(setDownloadPct)
      .catch(() => setAnnounce('The on-device model could not be downloaded on this browser.'))
      .finally(() => {
        setDownloadPct(null);
        refreshNano();
      });
  };

  const receipt: PrivacyReceipt | null = useMemo(() => {
    if (!output?.receipt || stale) return null;
    return { ...output.receipt, createdAt: Date.now() };
  }, [output, stale]);

  const nanoBar = nano === 'available' ? 'ready' : nano === 'checking' ? 'checking' : 'missing';
  const protection = analysis?.protectionLevel ?? (engine.nanoAvailable ? 'full' : 'basic');

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col bg-paper text-inkwell">
      <div className="aurora-layer" aria-hidden="true" />
      <div className="sr-only" aria-live="polite">
        {announce}
      </div>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
        <p className="eyebrow text-inkwell-faint">Workspace</p>
        <h1 className="font-display mt-1 text-display-page">Seal it before you send it</h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-inkwell-soft">
          Write on your side. The chamber seals personal data on this device, and the AI side only ever shows sealed
          text going out and restored answers coming back.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)_minmax(0,1fr)]">
          {/* YOUR SIDE */}
          <section
            aria-labelledby="your-side-title"
            aria-busy={engine.masking}
            className="glass-clear flex flex-col rounded-card p-4"
          >
            <p className="eyebrow text-inkwell-soft">Your side · stays on this device</p>
            <h2 id="your-side-title" className="mt-1 text-xl font-semibold">
              Write here
            </h2>

            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Sample cases">
              {SAMPLE_CASES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => pickSample(s.id)}
                  className={`inline-flex min-h-touch items-center gap-1.5 rounded-lg border border-inkwell/15 bg-paper-elev px-2.5 text-xs font-medium text-inkwell transition duration-fast ease-airlock hover:border-inkwell/30 ${FOCUS_RING}`}
                >
                  <Icon icon={FileText} size="xs" />
                  {s.label}
                </button>
              ))}
            </div>

            <label htmlFor="ws-task" className="mt-4 text-[13px] font-medium text-inkwell">
              What should the AI do?
            </label>
            <input
              id="ws-task"
              value={task}
              onChange={(e) => setTask(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && canMask) onMask();
              }}
              placeholder="Summarize in 3 bullet points"
              className={`mt-1.5 w-full rounded-input border border-inkwell/15 bg-paper-elev px-3 py-2.5 text-sm text-inkwell placeholder:text-inkwell-faint ${FOCUS_RING}`}
            />

            <label htmlFor="ws-text" className="mt-4 text-[13px] font-medium text-inkwell">
              Text
            </label>
            <div className="mt-1.5">
              <HighlightEditor
                id="ws-text"
                label="Text"
                value={text}
                onChange={setText}
                detections={live.detections}
                placeholder="Paste an email, a note, a contract clause… or pick a sample case above."
                describedBy="ws-live-status"
              />
            </div>
            <div id="ws-live-status" className="mt-2 min-h-[20px] text-[13px] text-inkwell-soft">
              {live.nanoPending ? (
                <span className="flex items-center gap-2">
                  <Skeleton className="h-3 w-24" label="The on-device model is checking" />
                  The on-device model is checking…
                </span>
              ) : text.trim() ? (
                live.detections.length === 0 ? (
                  'Nothing sensitive found yet. Keep typing.'
                ) : (
                  `${live.detections.length} sensitive item${live.detections.length === 1 ? '' : 's'} found — ` +
                  (live.nanoUsed
                    ? 'the on-device model confirmed them.'
                    : 'rules found them; the sealed view confirms.')
                )
              ) : (
                'Your words never leave this device unsealed.'
              )}
            </div>

            {!online && (
              <p className="mt-2 flex items-start gap-2 rounded-lg border border-inkwell/15 bg-paper-elev px-3 py-2 text-[13px] text-inkwell-soft">
                <Icon icon={WifiOff} size="sm" className="mt-0.5 shrink-0" />
                You are offline. Masking still works on this device; sending will queue.
              </p>
            )}

            {engine.maskError && (
              <div
                role="alert"
                className="mt-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[13px] text-inkwell"
              >
                <p className="flex items-start gap-2">
                  <Icon icon={OctagonX} size="sm" className="mt-0.5 shrink-0 text-danger" />
                  <span>Sealing failed: {engine.maskError}</span>
                </p>
                <div className="mt-2">
                  <Button variant="ghost" onClick={onMask} disabled={!canMask}>
                    Try again
                  </Button>
                </div>
              </div>
            )}

            <div className="mt-3 flex items-center gap-2">
              <Button
                onClick={onMask}
                disabled={!canMask}
                loading={engine.masking}
                icon={<Icon icon={ScanLine} size="sm" />}
                className="flex-1"
              >
                {engine.masking
                  ? engine.nanoAvailable
                    ? 'The on-device model is reading…'
                    : 'Sealing…'
                  : analysis && !stale
                    ? 'Seal again'
                    : 'Seal on device'}
              </Button>
              {engine.masking ? (
                <Button variant="ghost" onClick={engine.cancelMask}>
                  Cancel
                </Button>
              ) : (
                (text || analysis) && (
                  <Button variant="ghost" onClick={clearAll} aria-label="Clear" className="px-3">
                    <Icon icon={RotateCcw} size="sm" />
                  </Button>
                )
              )}
            </div>
            <p className="mt-2 text-xs text-inkwell-faint">
              {customTerms.length
                ? `Team terms: ${customTerms.slice(0, 4).join(', ')}${customTerms.length > 4 ? '…' : ''}. `
                : 'No team terms. '}
              {!user && 'Sign in to sync your team policy and keep receipts.'}
            </p>
          </section>

          {/* AIRLOCK CHAMBER */}
          <Chamber
            phase={phase}
            zone={chamberZone}
            masked={masked}
            sealMode={engine.sealMode}
            fakeMode={fakeMode}
            onFakeModeChange={onFakeMode}
            allow={allowSet}
            onToggle={(e) => engine.toggleAllow(e.text)}
            error={
              output && (output.decision.route === 'blocked' || !output.leak.ok) ? output.decision.reason : null
            }
            onRetry={onMask}
            stale={stale}
            queuedCount={Math.max(engine.queued.length, outboxPending ? 1 : 0)}
          />

          {/* AI SIDE */}
          <section
            aria-labelledby="ai-side-title"
            aria-busy={engine.running}
            className="glass-frost flex flex-col rounded-card p-4"
          >
            <p className="eyebrow text-cloud">AI side · sees sealed text only</p>
            <h2 id="ai-side-title" className="mt-1 text-xl font-semibold">
              Restored answer
            </h2>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <div
                className="inline-flex rounded-input border border-inkwell/15 bg-paper-elev p-0.5"
                role="radiogroup"
                aria-label="Where to run"
              >
                {ROUTE_CHOICES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={force === c.id}
                    onClick={() => setForce(c.id)}
                    disabled={c.id === 'local' && !engine.nanoAvailable}
                    title={
                      c.id === 'local' && !engine.nanoAvailable
                        ? 'The on-device model is not available on this device'
                        : undefined
                    }
                    className={`min-h-touch rounded-[10px] px-2.5 text-xs font-medium transition duration-fast ease-airlock disabled:opacity-40 ${FOCUS_RING} ${
                      force === c.id ? 'bg-inkwell text-paper' : 'text-inkwell-soft hover:text-inkwell'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <Button
                onClick={onSend}
                disabled={!canSend}
                loading={engine.running}
                icon={<Icon icon={Send} size="sm" />}
                className="ml-auto"
              >
                {engine.running ? 'Sending…' : 'Send sealed'}
              </Button>
            </div>

            {stale && masked && (
              <p className="mt-3 rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-[13px] text-inkwell">
                The text changed. Seal again before sending.
              </p>
            )}
            {blockMessage && (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[13px] text-inkwell"
              >
                {blockMessage}
              </p>
            )}
            {!online && aiZone === 'empty' && (
              <p className="mt-3 flex items-start gap-2 rounded-lg border border-inkwell/15 bg-paper-elev px-3 py-2 text-[13px] text-inkwell-soft">
                <Icon icon={WifiOff} size="sm" className="mt-0.5 shrink-0" />
                You are offline. New requests will queue, sealed, until you are back online.
              </p>
            )}

            <AnimatePresence>
              {phase === 'return' && (
                <motion.div
                  key="packet-arrival"
                  layoutId="airlock-packet"
                  transition={reduceMotion ? REDUCED_FADE : SPRING_UI}
                  className="mt-3 rounded-input border border-cloud/30 bg-cloud-soft p-3"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                >
                  <p className="text-xs font-semibold text-inkwell">Sealed message arrived — restoring your originals…</p>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="mt-3 flex flex-1 flex-col">
              {aiZone === 'empty' && (
                <EmptyState
                  title="No answer yet"
                  body="Seal your text, then press Send sealed. Simple tasks stay on-device; heavy ones go to the cloud, sealed."
                  action={
                    <Button variant="ghost" onClick={() => pickSample(SAMPLE_CASES[0].id)}>
                      Load a sample case
                    </Button>
                  }
                />
              )}

              {aiZone === 'working' && (
                <div aria-label="Sending the sealed message">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-11/12" />
                    <Skeleton className="h-4 w-4/5" />
                    <Skeleton className="h-4 w-3/5" />
                  </div>
                  <p className="mt-2 text-[13px] text-inkwell-soft">Sending the sealed message…</p>
                </div>
              )}

              {aiZone === 'blocked' && (
                <div className="rounded-input border border-warn/40 bg-warn-soft p-4">
                  <Chip tone="warn" icon={Inbox}>
                    Queued (sealed)
                  </Chip>
                  <p className="mt-2 text-[13px] leading-relaxed text-inkwell">
                    You are offline. The sealed request waits in the outbox and will send itself when you are back
                    online.
                  </p>
                </div>
              )}

              {aiZone === 'error' && output && (
                <div role="alert" className="rounded-input border border-danger/30 bg-danger/10 p-4">
                  <p className="flex items-start gap-2 text-sm font-semibold text-danger">
                    <Icon icon={OctagonX} size="sm" className="mt-0.5 shrink-0" />
                    {sendBlocked ? 'Sending blocked.' : 'The request failed.'}
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-inkwell">
                    {sendBlocked
                      ? 'The leak check found personal data in the payload. Nothing was sent.'
                      : (output.error ?? 'Something went wrong. Nothing was revealed.')}
                  </p>
                  <div className="mt-3">
                    {sendBlocked ? (
                      <Button variant="ghost" onClick={onMask} disabled={!canMask}>
                        Seal again
                      </Button>
                    ) : (
                      <Button variant="ghost" onClick={onSend} disabled={!canSend}>
                        Try again
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {aiZone === 'ready' && output?.answer && (
                <div className="flex flex-1 flex-col">
                  {output.maskedAnswer && (
                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => setShowMaskedAnswer((v) => !v)}
                        className={`min-h-touch rounded-lg px-2 text-xs text-inkwell-soft underline-offset-2 hover:text-inkwell hover:underline ${FOCUS_RING}`}
                      >
                        {showMaskedAnswer ? 'Show restored answer' : 'Show what the cloud answered'}
                      </button>
                    </div>
                  )}
                  <div
                    className={`mt-1 max-h-[52vh] flex-1 overflow-y-auto break-words rounded-input border border-inkwell/10 bg-paper-elev px-3 py-2.5 text-[14.5px] leading-7 text-inkwell lg:max-h-none ${
                      phase === 'return' ? 'alk-shimmer' : ''
                    }`}
                  >
                    {showMaskedAnswer && output.maskedAnswer ? (
                      <AnswerLight text={output.maskedAnswer} tokens />
                    ) : (
                      <AnswerLight text={output.answer} />
                    )}
                  </div>
                  {output.cloud?.searchEntryPointHtml && (
                    <iframe
                      title="Google Search suggestions"
                      sandbox="allow-popups allow-popups-to-escape-sandbox"
                      srcDoc={output.cloud.searchEntryPointHtml}
                      className="mt-3 h-16 w-full rounded-lg border-0 bg-transparent"
                    />
                  )}
                  {!!output.cloud?.sources?.length && (
                    <ul className="mt-2 space-y-1 text-xs">
                      {output.cloud.sources.slice(0, 5).map((s) => (
                        <li key={s.uri} className="truncate">
                          <a
                            href={s.uri}
                            target="_blank"
                            rel="noreferrer"
                            className={`text-cloud underline-offset-2 hover:underline ${FOCUS_RING} rounded`}
                          >
                            {s.title || s.uri}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-inkwell/10 pt-3">
                    <Button variant="ghost" onClick={() => setPayloadOpen(true)} icon={<Icon icon={Eye} size="sm" />}>
                      What the AI saw
                    </Button>
                    <span className="text-xs text-inkwell-faint">
                      {output.receipt
                        ? user
                          ? 'Privacy receipt saved (counts + hash only).'
                          : 'Sign in to keep a privacy receipt.'
                        : null}
                      {engine.receiptError && (
                        <span className="text-danger"> Receipt not saved: {engine.receiptError}</span>
                      )}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {engine.flushed.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-inkwell/10 pt-3">
                <p className="text-xs font-medium text-inkwell">Sent from the outbox</p>
                {engine.flushed.slice(0, 3).map((f) => (
                  <div
                    key={f.id}
                    className="rounded-input border border-inkwell/10 bg-paper-elev px-3 py-2 text-[13px] text-inkwell"
                  >
                    <p className="line-clamp-4 whitespace-pre-wrap">{f.answer}</p>
                    {!f.restored && (
                      <p className="mt-1 text-xs text-inkwell-faint">
                        Tokens kept: this answer was queued in an earlier session.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="mt-4 grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <ScoreCard
            ring={ringScore}
            foundLine={foundLine}
            riskLine={riskLine}
            threshold={threshold}
            onThreshold={(n) => {
              thresholdTouched.current = true;
              setThreshold(n);
              if (masked && !stale) setAnnounce(`Threshold set to ${n} out of 100.`);
            }}
            blocked={blocked}
            blockMessage={blockMessage}
          />
          <RouteCard
            decision={output && !stale ? output.decision : null}
            latencyMs={output && !stale ? output.latencyMs : null}
          />
          <ReceiptWrap receipt={receipt} />
          <TryBreakCard
            status={tryBreak.status}
            answer={tryBreak.answer}
            error={tryBreak.error}
            canRun={!!masked && !stale && tryBreak.status !== 'working'}
            onRun={() => void onTryBreak()}
          />
          <ProtectionCard
            level={protection}
            nano={nano}
            sealMode={engine.sealMode}
            downloadPct={downloadPct}
            onDownloadNano={onDownloadNano}
          />
        </div>
      </main>

      <div className="sticky bottom-0 z-sticky mt-6">
        <AirlockStatusBar
          online={online}
          nano={nanoBar}
          protection={protection}
          configLive={policyLive}
          teamName={user ? policy.name : undefined}
        />
      </div>

      {payloadOpen && output && <PayloadDialog open onClose={() => setPayloadOpen(false)} output={output} />}
    </div>
  );
}
