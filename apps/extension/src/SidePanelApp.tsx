import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Copy, ExternalLink, Eye, FileText, Inbox, RotateCcw, ScanLine, Send, X } from 'lucide-react';
import {
  DEFAULT_BLOCK_THRESHOLD,
  detectRegex,
  FakeMapper,
  SAMPLE_CASES,
  countByType,
  scoreDetections,
  type Detection,
  type Entity,
} from '@airlock/core';
import {
  Answer,
  Button,
  Chip,
  EmptyState,
  FOCUS_RING,
  Icon,
  MaskedText,
  ProtectionBadge,
  ReceiptCard,
  RouteBadge,
  ScoreRing,
  Skeleton,
  Toast,
  ToastRegion,
  type ToastTone,
} from '@airlock/ui';
import { useAirlockPanel, type ForceRoute } from './lib/useAirlockPanel';
import { useNanoStatus, useOnline, useRemoteSettings } from './lib/usePanelEnvironment';
import { useIncomingText } from './lib/useIncomingText';
import { maskedCopyText } from './lib/maskedCopy';
import { copyText } from './lib/clipboard';
import { WEB_APP_URL } from './lib/config';
import type { PendingText } from './lib/messages';
import { Logo } from './components/Logo';
import { PayloadDetails } from './components/PayloadDetails';
import { SiteToggles } from './components/SiteToggles';
import { StatusFooter } from './components/StatusFooter';

const ROUTE_CHOICES: { id: ForceRoute; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'local', label: 'On-device' },
  { id: 'cloud', label: 'Cloud' },
];

type PanelToast = { tone: ToastTone; title: string; body?: string } | null;

/** Blanks registered fakes so resealing with stand-ins never counts as residual findings. */
function blankFakes(sealed: string, fakes: readonly string[]): string {
  let out = sealed;
  for (const f of [...fakes].sort((a, b) => b.length - a.length)) {
    if (f.trim().length < 2) continue;
    out = out.split(f).join(' '.repeat(f.length));
  }
  return out;
}

export default function SidePanelApp() {
  const online = useOnline();
  const nano = useNanoStatus();
  const settings = useRemoteSettings();
  const engine = useAirlockPanel({ settings, online, nanoAvailable: nano.status === 'available' });
  const { analysis, masked, display, output } = engine;

  const [text, setText] = useState('');
  const [task, setTask] = useState('');
  const [incoming, setIncoming] = useState<PendingText | null>(null);
  const [force, setForce] = useState<ForceRoute>('auto');
  const [showMasked, setShowMasked] = useState(false);
  const [showPayload, setShowPayload] = useState(false);
  const [toast, setToast] = useState<PanelToast>(null);
  const taskRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef(0);
  const fakeMapperRef = useRef<FakeMapper | null>(null);
  const getMapper = (): FakeMapper => (fakeMapperRef.current ??= new FakeMapper());

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // Remote Config applies live: one toast per real value change, never on first paint
  // (the settings object identity changes on mount while values stay the same).
  const prevSettings = useRef('');
  useEffect(() => {
    const snapshot = JSON.stringify(settings);
    if (!prevSettings.current) {
      prevSettings.current = snapshot;
      return;
    }
    if (prevSettings.current === snapshot) return;
    prevSettings.current = snapshot;
    window.clearTimeout(toastTimer.current);
    setToast({
      tone: 'info',
      title: 'Settings updated live',
      body: `Cloud model ${settings.cloudModel}. No reload needed.`,
    });
    toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  }, [settings]);

  const startOver = (nextText: string, nextTask: string) => {
    setText(nextText);
    setTask(nextTask);
    setShowMasked(false);
    setShowPayload(false);
    setToast(null);
    engine.reset();
  };

  useIncomingText((pending) => {
    startOver(pending.text, '');
    setIncoming(pending);
    window.setTimeout(() => taskRef.current?.focus(), 0);
  });

  const stale = !!analysis && (analysis.text !== text || analysis.task !== task);
  const fakeMode = engine.sealMode === 'fakes';
  const onFakeModeChange = (v: boolean) => {
    engine.reseal(v ? { mode: 'fakes', fakes: getMapper(), fakeLocale: 'INTL' } : { mode: 'tokens' });
  };

  // Privacy score: live detections while typing, residual detections in the sealed text.
  const terms = engine.customTerms;
  const liveDetections = useMemo<Detection[]>(() => {
    try {
      return [...detectRegex(text, { customTerms: terms }), ...detectRegex(task, { customTerms: terms })];
    } catch {
      return [];
    }
  }, [text, task, terms]);
  const liveScore = useMemo(
    () => scoreDetections(liveDetections, { blockThreshold: DEFAULT_BLOCK_THRESHOLD }),
    [liveDetections]
  );
  const residual = useMemo<Detection[]>(() => {
    if (!masked) return [];
    let sealed = `${masked.task.maskedText}\n${masked.text.maskedText}`;
    if (fakeMode) sealed = blankFakes(sealed, masked.fakes?.list() ?? []);
    try {
      return detectRegex(sealed, { customTerms: terms });
    } catch {
      return [];
    }
  }, [masked, fakeMode, terms]);
  const payloadScore = useMemo(
    () => scoreDetections(residual, { blockThreshold: DEFAULT_BLOCK_THRESHOLD }),
    [residual]
  );
  const ringScore = masked && !stale ? payloadScore : liveScore;

  const entities: Entity[] = masked ? [...masked.text.entities, ...masked.task.entities] : [];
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

  const blockedByScore = !!masked && !stale && !engine.masking && payloadScore.blocked;
  const canMask = text.trim().length > 0 && !engine.masking;
  const canSend = !!masked && !stale && !engine.running && !engine.masking && !blockedByScore;

  const visible = useMemo(() => new Set(engine.allow), [engine.allow]);
  const counts = Object.entries(countByType(entities)).sort((a, b) => b[1] - a[1]);
  const tokenCount = new Set(entities.map((e) => e.token)).size;
  const termList = terms.slice(0, 4).join(', ') + (terms.length > 4 ? '…' : '');

  const flash = (next: Exclude<PanelToast, null>, ms = 3500) => {
    window.clearTimeout(toastTimer.current);
    setToast(next);
    toastTimer.current = window.setTimeout(() => setToast(null), ms);
  };

  const pickSample = (id: string) => {
    const sample = SAMPLE_CASES.find((c) => c.id === id);
    if (!sample) return;
    setIncoming(null);
    startOver(sample.text, sample.task);
  };

  const onMask = () => {
    setShowPayload(false);
    setShowMasked(false);
    engine.mask(text, task);
  };

  const onCopyMasked = async () => {
    if (!masked) return;
    const copy = maskedCopyText(masked, {
      customTerms: terms,
      allowValues: engine.allow,
      ...(fakeMode && masked.fakes ? { fakes: masked.fakes } : {}),
    });
    if (!copy.ok) {
      flash({ tone: 'error', title: 'Not copied', body: 'The leak check still found personal data. Nothing was copied.' });
      return;
    }
    const ok = await copyText(copy.text);
    flash(
      ok
        ? { tone: 'success', title: 'Masked text copied', body: 'Paste it in place of the original text.' }
        : { tone: 'error', title: 'Copy failed', body: 'Try again.' }
    );
  };

  const shownAnswer = output?.answer ? (showMasked && output.maskedAnswer ? output.maskedAnswer : output.answer) : '';
  const onCopyAnswer = async () => {
    if (!shownAnswer) return;
    const ok = await copyText(shownAnswer);
    flash(
      ok
        ? { tone: 'success', title: 'Answer copied' }
        : { tone: 'error', title: 'Copy failed', body: 'Try again.' }
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-paper text-inkwell">
      <header className="sticky top-0 z-sticky border-b border-inkwell/10 bg-paper-elev/95 backdrop-blur">
        <div className="flex h-12 items-center gap-2 px-3">
          <Logo />
          <a
            href={WEB_APP_URL}
            target="_blank"
            rel="noreferrer"
            className={`ml-auto inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs text-inkwell-soft transition duration-fast ease-airlock hover:bg-paper hover:text-inkwell ${FOCUS_RING}`}
            title="Team policy, privacy receipts and the audit dashboard"
          >
            Open the web app <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-3 px-3 py-3">
        {incoming && (
          <div className="flex items-start gap-2.5 rounded-card border border-local/30 bg-local-soft px-3 py-2.5 text-xs leading-5" role="status">
            <Icon icon={Inbox} size="sm" className="mt-0.5 shrink-0 text-local" />
            <div className="min-w-0 flex-1 text-inkwell">
              <span className="font-medium">
                {incoming.via === 'paste' ? 'Pasted' : 'Selected'} on {incoming.source || 'a web page'}.
              </span>{' '}
              Mask it, then ask here or copy the masked version back to the chat.
              {incoming.truncated && <span className="mt-1 block font-medium text-warn">Very long text: only the beginning was kept.</span>}
            </div>
            <button
              type="button"
              onClick={() => setIncoming(null)}
              className={`-m-1 shrink-0 rounded-md p-1 text-inkwell-faint transition duration-fast ease-airlock hover:text-inkwell ${FOCUS_RING}`}
              aria-label="Dismiss"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* 1. Input */}
        <section className="flex flex-col rounded-card border border-inkwell/10 bg-paper-elev p-4 shadow-card" aria-labelledby="input-title">
          <StepTitle n={1} id="input-title" title="Sensitive input" hint="Stays on this device" />
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Sample cases">
            {SAMPLE_CASES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => pickSample(s.id)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border border-inkwell/15 bg-paper px-2.5 text-xs font-medium text-inkwell transition duration-fast ease-airlock hover:border-inkwell/30 ${FOCUS_RING}`}
              >
                <Icon icon={FileText} size="xs" className="text-inkwell-faint" />
                {s.label}
              </button>
            ))}
          </div>
          <label htmlFor="input-text" className="mt-3 text-[13px] font-medium text-inkwell-soft">
            Text
          </label>
          <textarea
            id="input-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste an email, a note, a contract clause… or pick a sample case above."
            className={`mt-1.5 min-h-[150px] w-full resize-y rounded-input border border-inkwell/15 bg-paper px-3 py-2 font-[inherit] text-sm leading-6 text-inkwell outline-none transition duration-fast ease-airlock placeholder:text-inkwell-faint focus:border-local ${FOCUS_RING}`}
            spellCheck={false}
          />
          <label htmlFor="input-task" className="mt-3 text-[13px] font-medium text-inkwell-soft">
            What should the AI do?
          </label>
          <input
            id="input-task"
            ref={taskRef}
            value={task}
            onChange={(e) => setTask(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && canMask && onMask()}
            placeholder="Summarize in 3 bullet points"
            className={`mt-1.5 w-full rounded-input border border-inkwell/15 bg-paper px-3 py-2 text-sm text-inkwell outline-none transition duration-fast ease-airlock placeholder:text-inkwell-faint focus:border-local ${FOCUS_RING}`}
          />
          <div className="mt-3 flex items-center gap-2">
            <Button onClick={onMask} disabled={!canMask} loading={engine.masking} icon={!engine.masking ? <Icon icon={ScanLine} size="sm" /> : undefined} className="flex-1">
              {engine.masking
                ? engine.nanoAvailable
                  ? 'Gemini Nano is reading…'
                  : 'Masking…'
                : analysis && !stale
                  ? 'Mask again'
                  : 'Mask on device'}
            </Button>
            {(text || analysis) && (
              <Button
                variant="ghost"
                onClick={() => {
                  setIncoming(null);
                  startOver('', '');
                }}
                title="Clear"
              >
                <Icon icon={RotateCcw} size="sm" /> Clear
              </Button>
            )}
          </div>
          <p className="mt-2 text-xs leading-5 text-inkwell-faint">
            {terms.length ? `Team terms (default policy): ${termList}${/[.…]$/.test(termList) ? '' : '.'} ` : ''}
            Your team&apos;s own policy applies in the web app.
          </p>
        </section>

        {/* 2. Masking view */}
        <section className="flex flex-col rounded-card border border-inkwell/10 bg-paper-elev p-4 shadow-card" aria-labelledby="mask-title" aria-busy={engine.masking}>
          <div className="flex items-start gap-3">
            <StepTitle n={2} id="mask-title" title="What leaves the device" hint="Select a token if it is not sensitive" />
            {analysis && (
              <span className="ml-auto shrink-0">
                <ProtectionBadge level={analysis.protectionLevel} compact />
              </span>
            )}
          </div>

          <div className="mt-3 inline-flex rounded-input border border-inkwell/15 bg-paper p-0.5" role="radiogroup" aria-label="Seal mode">
            {(
              [
                { id: false, label: 'Tokens' },
                { id: true, label: 'Fakes' },
              ] as const
            ).map((c) => (
              <button
                key={c.label}
                type="button"
                role="radio"
                aria-checked={fakeMode === c.id}
                onClick={() => onFakeModeChange(c.id)}
                title={
                  c.id
                    ? 'Seal with realistic stand-ins. Originals stay on this device.'
                    : 'Seal with opaque tokens such as PERSON 1.'
                }
                className={`min-h-touch flex-1 rounded-[10px] px-2.5 text-xs font-medium transition duration-fast ease-airlock ${FOCUS_RING} ${
                  fakeMode === c.id ? 'bg-inkwell text-paper' : 'text-inkwell-soft hover:text-inkwell'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="mt-3 flex items-center gap-3 rounded-input border border-inkwell/10 bg-paper p-3">
            <ScoreRing score={ringScore.score} size={72} />
            <div className="min-w-0 flex-1 text-xs leading-relaxed text-inkwell-soft">
              <p>{foundLine}</p>
              <p className="mt-1">{riskLine}</p>
            </div>
          </div>

          {engine.masking ? (
            <div className="mt-3 space-y-2" aria-label="Sealing on this device">
              <Skeleton className="h-3 w-[92%]" label="Sealing on this device" />
              <Skeleton className="h-3 w-[78%]" label="Sealing on this device" />
              <Skeleton className="h-3 w-[85%]" label="Sealing on this device" />
            </div>
          ) : masked ? (
            <div className={`mt-3 flex flex-col transition duration-fast ease-airlock ${stale ? 'opacity-50' : ''}`}>
              {stale && (
                <p className="mb-3 rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-xs text-inkwell">
                  The text changed. Mask again before sending or copying.
                </p>
              )}
              {analysis?.protectionLevel === 'basic' && (
                <p className="mb-3 rounded-lg border border-inkwell/10 bg-paper px-3 py-2 text-xs leading-5 text-inkwell-soft">
                  Basic protection: rules found IDs, phones, emails, cards, bank numbers and known names.
                  {analysis.nanoError ? ' Gemini Nano failed on this text.' : ' Gemini Nano is not available here.'} Check names before
                  sending.
                </p>
              )}
              {display && display.task.originalText.trim() && (
                <div className="mb-3 rounded-input border border-inkwell/10 bg-paper px-3 py-2">
                  <div className="eyebrow text-inkwell-faint">Task</div>
                  <MaskedText text={display.task.originalText} entities={display.task.entities} visible={visible} onToggle={(e) => engine.toggleAllow(e.text)} sealMode={engine.sealMode} />
                </div>
              )}
              <div className="max-h-[42vh] overflow-y-auto rounded-input border border-inkwell/10 bg-paper px-3 py-2">
                {display && (
                  <MaskedText text={display.text.originalText} entities={display.text.entities} visible={visible} onToggle={(e) => engine.toggleAllow(e.text)} sealMode={engine.sealMode} />
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="mr-1 text-inkwell-soft">
                  {entities.length} item{entities.length === 1 ? '' : 's'} masked
                  {fakeMode ? ' as realistic stand-ins' : ` as ${tokenCount} token${tokenCount === 1 ? '' : 's'}`}
                </span>
                {counts.map(([type, n]) => (
                  <Chip key={type} tone="neutral">
                    <span className="font-mono text-[11px]">
                      {type} {n}
                    </span>
                  </Chip>
                ))}
                {analysis?.nanoMs !== undefined && analysis.protectionLevel === 'full' && (
                  <span className="ml-auto font-mono text-[11px] text-inkwell-faint">Nano {analysis.nanoMs} ms</span>
                )}
              </div>
              {blockedByScore && (
                <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[13px] text-inkwell">
                  Sending is blocked: the sealed message scores {payloadScore.score} out of 100, below the threshold of{' '}
                  {DEFAULT_BLOCK_THRESHOLD}. Seal every item again before sending.
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-inkwell/10 pt-3">
                <Button variant="ghost" onClick={onCopyMasked} disabled={stale}>
                  <Icon icon={Copy} size="sm" /> Copy masked text
                </Button>
                <span className="min-w-0 flex-1 text-xs text-inkwell-faint">For ChatGPT, Claude or any other AI.</span>
              </div>
            </div>
          ) : (
            <div className="mt-3">
              <EmptyState
                icon={ScanLine}
                title="Nothing sealed yet"
                body="Write on your side, then press Mask on device. Names, IDs, phone numbers, emails, bank details, health data and amounts become tokens like PERSON 1."
                action={
                  <Button variant="ghost" onClick={() => SAMPLE_CASES[0] && pickSample(SAMPLE_CASES[0].id)}>
                    Try a sample case
                  </Button>
                }
              />
            </div>
          )}
        </section>

        {/* 3. Answer */}
        <section className="flex flex-col rounded-card border border-inkwell/10 bg-paper-elev p-4 shadow-card" aria-labelledby="result-title" aria-live="polite">
          <StepTitle n={3} id="result-title" title="Answer" hint="Restored on this device" />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-input border border-inkwell/15 bg-paper p-0.5" role="radiogroup" aria-label="Where to run">
              {ROUTE_CHOICES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={force === c.id}
                  onClick={() => setForce(c.id)}
                  disabled={c.id === 'local' && !engine.nanoAvailable}
                  title={c.id === 'local' && !engine.nanoAvailable ? 'Gemini Nano is not available on this device' : undefined}
                  className={`rounded-[10px] px-2.5 py-1 text-xs font-medium transition duration-fast ease-airlock disabled:opacity-40 ${FOCUS_RING} ${
                    force === c.id ? 'bg-inkwell text-paper' : 'text-inkwell-soft hover:text-inkwell'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <Button onClick={() => engine.send(force)} disabled={!canSend} loading={engine.running} icon={!engine.running ? <Icon icon={Send} size="sm" /> : undefined} className="ml-auto">
              {engine.running ? 'Working…' : 'Send'}
            </Button>
          </div>

          {output ? (
            <div className="mt-3 flex flex-col">
              <div className="flex flex-wrap items-center gap-2">
                <RouteBadge route={output.decision.route} fallback={output.decision.fallback} />
                <span className="truncate font-mono text-[11px] text-inkwell-faint">{output.decision.model}</span>
                <span className="ml-auto font-mono text-xs tabular-nums text-inkwell-soft">{output.latencyMs} ms</span>
              </div>
              <p className="mt-2 text-[13px] leading-5 text-inkwell-soft">{output.decision.reason}</p>

              {output.error && output.decision.route !== 'outbox' && (
                <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[13px] text-inkwell [overflow-wrap:anywhere]">
                  {output.error === 'leak-check-failed'
                    ? 'Blocked: the leak check found personal data in the payload. Nothing was sent.'
                    : output.error}
                </p>
              )}
              {output.outboxItem && (
                <p className="mt-3 rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-[13px] text-inkwell">
                  Queued in the outbox (masked only). It will be sent and restored when you are back online, if this panel stays open.
                </p>
              )}

              {output.answer && (
                <>
                  <div className="mt-3 max-h-[55vh] overflow-y-auto rounded-input border border-inkwell/10 bg-paper px-3 py-2.5 text-[14px] leading-6 text-inkwell [overflow-wrap:anywhere]">
                    {showMasked && output.maskedAnswer ? <Answer text={output.maskedAnswer} tokens /> : <Answer text={output.answer} />}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button variant="ghost" onClick={onCopyAnswer}>
                      <Icon icon={Copy} size="sm" /> Copy answer
                    </Button>
                    {output.maskedAnswer && (
                      <button
                        type="button"
                        onClick={() => setShowMasked((v) => !v)}
                        className={`ml-auto text-xs text-inkwell-soft underline-offset-2 hover:text-inkwell hover:underline ${FOCUS_RING}`}
                      >
                        {showMasked ? 'Show restored answer' : 'Show what the cloud answered'}
                      </button>
                    )}
                  </div>
                </>
              )}

              {output.receipt && (
                <div className="mt-3">
                  <ReceiptCard
                    receipt={{ ...output.receipt, id: 'panel', createdAt: Date.now() }}
                    verifyHref={`${WEB_APP_URL}/verify`}
                  />
                </div>
              )}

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
                    <li key={s.uri}>
                      <a href={s.uri} target="_blank" rel="noreferrer" className={`break-all text-cloud underline-offset-2 hover:underline ${FOCUS_RING}`}>
                        {s.title || s.uri}
                      </a>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-3 border-t border-inkwell/10 pt-3">
                <Button variant="ghost" onClick={() => setShowPayload((v) => !v)} aria-expanded={showPayload} aria-controls="payload-details">
                  <Icon icon={Eye} size="sm" /> What Google saw
                  <ChevronDown className={`h-3.5 w-3.5 text-inkwell-faint transition duration-fast ease-airlock ${showPayload ? 'rotate-180' : ''}`} aria-hidden />
                </Button>
                {showPayload && <PayloadDetails id="payload-details" output={output} />}
              </div>
            </div>
          ) : (
            <div className="mt-3">
              {masked && !stale ? (
                <EmptyState
                  icon={Send}
                  title="Ready to send"
                  body="Press Send above: the router picks on-device or cloud and tells you why."
                />
              ) : (
                <EmptyState
                  icon={ScanLine}
                  title="No answer yet"
                  body="Mask first, then send. Simple tasks stay on-device; heavy ones go to the cloud, masked."
                  action={
                    <Button variant="ghost" onClick={onMask} disabled={!canMask}>
                      Mask on device
                    </Button>
                  }
                />
              )}
            </div>
          )}
        </section>

        {/* 4. Outbox */}
        <section className="flex flex-col rounded-card border border-inkwell/10 bg-paper-elev p-4 shadow-card" aria-labelledby="outbox-title">
          <div className="flex items-center gap-2">
            <Icon icon={Inbox} size="sm" className="text-inkwell-soft" />
            <h2 id="outbox-title" className="text-sm font-semibold text-inkwell">
              Outbox
            </h2>
            {engine.queued.length > 0 && (
              <span className="ml-auto">
                <Chip tone="warn">{engine.queued.length} queued</Chip>
              </span>
            )}
          </div>
          {engine.queued.length === 0 ? (
            <p className="mt-2 text-xs leading-relaxed text-inkwell-soft">
              Nothing waiting. When you are offline, sealed requests queue here and send automatically once you are back online and
              this panel is open.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {engine.queued.map((item) => {
                const items = Object.values(item.entityCounts).reduce((a, b) => a + b, 0);
                return (
                  <li key={item.id} className="rounded-input border border-inkwell/10 bg-paper px-3 py-2 text-xs text-inkwell-soft">
                    <span className="font-medium text-inkwell">
                      {items} item{items === 1 ? '' : 's'} sealed
                    </span>{' '}
                    · <span className="font-mono text-[11px]">{item.cloudModel}</span> · queued{' '}
                    {new Date(item.createdAt).toLocaleTimeString()}
                    <span className="mt-0.5 block text-[11px] text-inkwell-faint">
                      {online ? 'Sending as soon as the panel flushes the queue.' : 'Waiting for a connection.'}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {engine.flushed.length > 0 && (
            <div className="mt-3 space-y-2 border-t border-inkwell/10 pt-3">
              <div className="text-xs font-medium text-inkwell">Sent from the outbox</div>
              {engine.flushed.slice(0, 3).map((f) => (
                <div key={f.id} className="rounded-input border border-inkwell/10 bg-paper px-3 py-2 text-[13px] text-inkwell">
                  <p className="line-clamp-4 whitespace-pre-wrap [overflow-wrap:anywhere]">{f.answer}</p>
                  {!f.restored && <p className="mt-1 text-xs text-inkwell-faint">Tokens kept: this answer was queued in an earlier session.</p>}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 5. Per-site protection */}
        <SiteToggles />
      </main>

      <StatusFooter
        online={online}
        nano={nano.status}
        refreshNano={nano.refresh}
        settings={settings}
        piiMasked={engine.stats.piiMasked}
        cloudAvoided={engine.stats.cloudAvoided}
        queued={engine.queued.length}
      />

      {toast && (
        <ToastRegion>
          <Toast tone={toast.tone} title={toast.title} body={toast.body} onDismiss={() => setToast(null)} />
        </ToastRegion>
      )}
    </div>
  );
}

function StepTitle({ n, id, title, hint }: { n: number; id: string; title: string; hint: string }) {
  return (
    <div className="flex items-baseline gap-2.5">
      <span className="font-mono text-xs text-inkwell-faint">0{n}</span>
      <div>
        <h2 id={id} className="font-semibold text-inkwell">
          {title}
        </h2>
        <p className="text-xs text-inkwell-faint">{hint}</p>
      </div>
    </div>
  );
}
