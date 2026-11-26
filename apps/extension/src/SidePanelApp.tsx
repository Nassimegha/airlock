import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, ChevronDown, Copy, ExternalLink, Eye, FileText, Inbox, Loader2, RotateCcw, ScanLine, Send, X } from 'lucide-react';
import { SAMPLE_CASES, countByType, type Entity } from '@airlock/core';
import { Answer, MaskedText, ProtectionBadge, RouteBadge } from '@airlock/ui';
import { useAirlockPanel, type ForceRoute } from './lib/useAirlockPanel';
import { useNanoStatus, useOnline, useRemoteSettings } from './lib/usePanelEnvironment';
import { useIncomingText } from './lib/useIncomingText';
import { maskedCopyText } from './lib/maskedCopy';
import { copyText } from './lib/clipboard';
import { WEB_APP_URL } from './lib/config';
import type { PendingText } from './lib/messages';
import { Logo } from './components/Logo';
import { PayloadDetails } from './components/PayloadDetails';
import { StatusFooter } from './components/StatusFooter';

const ROUTE_CHOICES: { id: ForceRoute; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'local', label: 'On-device' },
  { id: 'cloud', label: 'Cloud' },
];

type Notice = { target: 'masked' | 'answer'; ok: boolean; text: string } | null;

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
  const [notice, setNotice] = useState<Notice>(null);
  const taskRef = useRef<HTMLInputElement>(null);
  const noticeTimer = useRef(0);

  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  const startOver = (nextText: string, nextTask: string) => {
    setText(nextText);
    setTask(nextTask);
    setShowMasked(false);
    setShowPayload(false);
    setNotice(null);
    engine.reset();
  };

  useIncomingText((pending) => {
    startOver(pending.text, '');
    setIncoming(pending);
    window.setTimeout(() => taskRef.current?.focus(), 0);
  });

  const stale = !!analysis && (analysis.text !== text || analysis.task !== task);
  const canMask = text.trim().length > 0 && !engine.masking;
  const canSend = !!masked && !stale && !engine.running && !engine.masking;
  const visible = useMemo(() => new Set(engine.allow), [engine.allow]);
  const entities: Entity[] = masked ? [...masked.text.entities, ...masked.task.entities] : [];
  const counts = Object.entries(countByType(entities)).sort((a, b) => b[1] - a[1]);
  const tokenCount = new Set(entities.map((e) => e.token)).size;
  const terms = engine.customTerms;
  const termList = terms.slice(0, 4).join(', ') + (terms.length > 4 ? '…' : '');

  const flash = (next: Notice) => {
    window.clearTimeout(noticeTimer.current);
    setNotice(next);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 3500);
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
    const copy = maskedCopyText(masked, { customTerms: terms, allowValues: engine.allow });
    if (!copy.ok) {
      flash({ target: 'masked', ok: false, text: 'Not copied: the leak check still found personal data.' });
      return;
    }
    const ok = await copyText(copy.text);
    flash(
      ok
        ? { target: 'masked', ok, text: 'Copied. Paste it in place of the original text.' }
        : { target: 'masked', ok, text: 'Copy failed. Try again.' }
    );
  };

  const shownAnswer = output?.answer ? (showMasked && output.maskedAnswer ? output.maskedAnswer : output.answer) : '';
  const onCopyAnswer = async () => {
    if (!shownAnswer) return;
    const ok = await copyText(shownAnswer);
    flash({ target: 'answer', ok, text: ok ? 'Answer copied.' : 'Copy failed. Try again.' });
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-ink-800 bg-ink-950/95 backdrop-blur">
        <div className="flex h-12 items-center gap-2 px-3">
          <Logo />
          <a
            href={WEB_APP_URL}
            target="_blank"
            rel="noreferrer"
            className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-ink-400 transition hover:bg-ink-850 hover:text-ink-200"
            title="Team policy, privacy receipts and the audit dashboard"
          >
            Open the web app <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-3 px-3 py-3">
        {incoming && (
          <div className="flex items-start gap-2.5 rounded-xl border border-seal/30 bg-seal-deep px-3 py-2.5 text-xs leading-5" role="status">
            <Inbox className="mt-0.5 h-3.5 w-3.5 shrink-0 text-seal" aria-hidden />
            <div className="min-w-0 flex-1 text-ink-200">
              <span className="font-medium text-seal">
                {incoming.via === 'paste' ? 'Pasted' : 'Selected'} on {incoming.source || 'a web page'}.
              </span>{' '}
              Mask it, then ask here or copy the masked version back to the chat.
              {incoming.truncated && <span className="mt-1 block text-signal">Very long text: only the beginning was kept.</span>}
            </div>
            <button
              type="button"
              onClick={() => setIncoming(null)}
              className="-m-1 rounded-md p-1 text-ink-400 transition hover:text-ink-100"
              aria-label="Dismiss"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* 1. Input */}
        <section className="panel flex flex-col p-3.5" aria-labelledby="input-title">
          <StepTitle n={1} id="input-title" title="Sensitive input" hint="Stays on this device" />
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Sample cases">
            {SAMPLE_CASES.map((s) => (
              <button key={s.id} type="button" onClick={() => pickSample(s.id)} className="btn-ghost h-7 rounded-lg px-2.5 text-xs">
                <FileText className="h-3.5 w-3.5 text-ink-400" aria-hidden />
                {s.label}
              </button>
            ))}
          </div>
          <label htmlFor="input-text" className="label mt-3">
            Text
          </label>
          <textarea
            id="input-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste an email, a note, a contract clause… or pick a sample case above."
            className="field mt-1.5 min-h-[150px] resize-y font-[inherit] leading-6"
            spellCheck={false}
          />
          <label htmlFor="input-task" className="label mt-3">
            What should the AI do?
          </label>
          <input
            id="input-task"
            ref={taskRef}
            value={task}
            onChange={(e) => setTask(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && canMask && onMask()}
            placeholder="Summarize in 3 bullet points"
            className="field mt-1.5"
          />
          <div className="mt-3 flex items-center gap-2">
            <button type="button" onClick={onMask} disabled={!canMask} className="btn-primary flex-1">
              {engine.masking ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ScanLine className="h-4 w-4" aria-hidden />}
              {engine.masking
                ? engine.nanoAvailable
                  ? 'Gemini Nano is reading…'
                  : 'Masking…'
                : analysis && !stale
                  ? 'Mask again'
                  : 'Mask on device'}
            </button>
            {(text || analysis) && (
              <button
                type="button"
                onClick={() => {
                  setIncoming(null);
                  startOver('', '');
                }}
                className="btn-ghost w-10 px-0"
                aria-label="Clear"
                title="Clear"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </div>
          <p className="mt-2 text-xs leading-5 text-ink-500">
            {terms.length ? `Team terms (default policy): ${termList}${/[.…]$/.test(termList) ? '' : '.'} ` : ''}
            Your team&apos;s own policy applies in the web app.
          </p>
        </section>

        {/* 2. Masking view */}
        <section className="panel flex flex-col p-3.5" aria-labelledby="mask-title" aria-busy={engine.masking}>
          <div className="flex items-start gap-3">
            <StepTitle n={2} id="mask-title" title="What leaves the device" hint="Click a token if it is not sensitive" />
            {analysis && (
              <span className="ml-auto shrink-0">
                <ProtectionBadge level={analysis.protectionLevel} compact />
              </span>
            )}
          </div>
          {engine.masking ? (
            <MaskingSkeleton />
          ) : masked ? (
            <div className={`mt-3 flex flex-col transition ${stale ? 'opacity-50' : ''}`}>
              {stale && (
                <p className="mb-3 rounded-lg border border-signal/30 bg-signal-deep px-3 py-2 text-xs text-signal">
                  The text changed. Mask again before sending or copying.
                </p>
              )}
              {analysis?.protectionLevel === 'basic' && (
                <p className="mb-3 rounded-lg border border-ink-700 bg-ink-850 px-3 py-2 text-xs leading-5 text-ink-300">
                  Basic protection: rules found IDs, phones, emails, cards, bank numbers and known names.
                  {analysis.nanoError ? ' Gemini Nano failed on this text.' : ' Gemini Nano is not available here.'} Check names before
                  sending.
                </p>
              )}
              {display && display.task.originalText.trim() && (
                <div className="mb-3 rounded-xl border border-ink-800 bg-ink-950 px-3 py-2">
                  <div className="text-[11px] uppercase tracking-wider text-ink-500">Task</div>
                  <MaskedText text={display.task.originalText} entities={display.task.entities} visible={visible} onToggle={(e) => engine.toggleAllow(e.text)} />
                </div>
              )}
              <div className="max-h-[42vh] overflow-y-auto rounded-xl border border-ink-800 bg-ink-950 px-3 py-2">
                {display && (
                  <MaskedText text={display.text.originalText} entities={display.text.entities} visible={visible} onToggle={(e) => engine.toggleAllow(e.text)} />
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="mr-1 text-ink-400">
                  {entities.length} item{entities.length === 1 ? '' : 's'} masked as {tokenCount} token{tokenCount === 1 ? '' : 's'}
                </span>
                {counts.map(([type, n]) => (
                  <span key={type} className="rounded-md border border-ink-700 px-1.5 py-0.5 font-mono text-[11px] text-ink-300">
                    {type} {n}
                  </span>
                ))}
                {analysis?.nanoMs !== undefined && analysis.protectionLevel === 'full' && (
                  <span className="ml-auto text-ink-500">Nano {analysis.nanoMs} ms</span>
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-ink-800 pt-3">
                <button type="button" onClick={onCopyMasked} disabled={stale} className="btn-ghost h-8 px-3 text-xs">
                  {notice?.target === 'masked' && notice.ok ? <Check className="h-3.5 w-3.5 text-seal" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
                  Copy masked text
                </button>
                <span className="min-w-0 flex-1 text-xs text-ink-500" role="status">
                  {notice?.target === 'masked' ? (
                    <span className={notice.ok ? 'text-seal' : 'text-alert'}>{notice.text}</span>
                  ) : (
                    'For ChatGPT, Claude or any other AI.'
                  )}
                </span>
              </div>
            </div>
          ) : (
            <EmptyState>
              Masked text appears here. Names, IDs, phone numbers, emails, bank details, health data and amounts become tokens like{' '}
              <span className="token">PERSON_1</span>.
            </EmptyState>
          )}
        </section>

        {/* 3. Answer */}
        <section className="panel flex flex-col p-3.5" aria-labelledby="result-title" aria-live="polite">
          <StepTitle n={3} id="result-title" title="Answer" hint="Restored on this device" />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-ink-700 bg-ink-950 p-0.5" role="radiogroup" aria-label="Where to run">
              {ROUTE_CHOICES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={force === c.id}
                  onClick={() => setForce(c.id)}
                  disabled={c.id === 'local' && !engine.nanoAvailable}
                  title={c.id === 'local' && !engine.nanoAvailable ? 'Gemini Nano is not available on this device' : undefined}
                  className={`rounded-[10px] px-2.5 py-1 text-xs transition disabled:opacity-40 ${
                    force === c.id ? 'bg-ink-700 text-ink-100' : 'text-ink-400 hover:text-ink-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => engine.send(force)} disabled={!canSend} className="btn-primary ml-auto">
              {engine.running ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
              {engine.running ? 'Working…' : 'Send'}
            </button>
          </div>

          {output ? (
            <div className="mt-3 flex flex-col">
              <div className="flex flex-wrap items-center gap-2">
                <RouteBadge route={output.decision.route} fallback={output.decision.fallback} />
                <span className="truncate font-mono text-[11px] text-ink-500">{output.decision.model}</span>
                <span className="ml-auto font-mono text-xs tabular-nums text-ink-400">{output.latencyMs} ms</span>
              </div>
              <p className="mt-2 text-[13px] leading-5 text-ink-300">{output.decision.reason}</p>

              {output.error && output.decision.route !== 'outbox' && (
                <p className="mt-3 rounded-lg border border-alert/40 bg-alert-dim px-3 py-2 text-[13px] text-alert [overflow-wrap:anywhere]">
                  {output.error === 'leak-check-failed'
                    ? 'Blocked: the leak check found personal data in the payload. Nothing was sent.'
                    : output.error}
                </p>
              )}
              {output.outboxItem && (
                <p className="mt-3 rounded-lg border border-signal/30 bg-signal-deep px-3 py-2 text-[13px] text-signal">
                  Queued in the outbox (masked only). It will be sent and restored when you are back online, if this panel stays open.
                </p>
              )}

              {output.answer && (
                <>
                  <div className="mt-3 max-h-[55vh] overflow-y-auto rounded-xl border border-ink-800 bg-ink-950 px-3 py-2.5 text-[14px] leading-6 text-ink-200 [overflow-wrap:anywhere]">
                    {showMasked && output.maskedAnswer ? <Answer text={output.maskedAnswer} tokens /> : <Answer text={output.answer} />}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button type="button" onClick={onCopyAnswer} className="btn-ghost h-8 px-3 text-xs">
                      {notice?.target === 'answer' && notice.ok ? <Check className="h-3.5 w-3.5 text-seal" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
                      Copy answer
                    </button>
                    {notice?.target === 'answer' && (
                      <span className={`text-xs ${notice.ok ? 'text-seal' : 'text-alert'}`} role="status">
                        {notice.text}
                      </span>
                    )}
                    {output.maskedAnswer && (
                      <button
                        type="button"
                        onClick={() => setShowMasked((v) => !v)}
                        className="ml-auto text-xs text-ink-400 underline-offset-2 hover:text-ink-200 hover:underline"
                      >
                        {showMasked ? 'Show restored answer' : 'Show what the cloud answered'}
                      </button>
                    )}
                  </div>
                </>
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
                      <a href={s.uri} target="_blank" rel="noreferrer" className="break-all text-sky underline-offset-2 hover:underline">
                        {s.title || s.uri}
                      </a>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-3 border-t border-ink-800 pt-3">
                <button
                  type="button"
                  onClick={() => setShowPayload((v) => !v)}
                  aria-expanded={showPayload}
                  aria-controls="payload-details"
                  className="btn-ghost h-8 px-3 text-xs"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden /> What Google saw
                  <ChevronDown className={`h-3.5 w-3.5 text-ink-400 transition ${showPayload ? 'rotate-180' : ''}`} aria-hidden />
                </button>
                {showPayload && <PayloadDetails id="payload-details" output={output} />}
              </div>
            </div>
          ) : (
            <EmptyState>
              {masked && !stale ? (
                <>
                  Ready. Press <span className="text-ink-200">Send</span>: the router picks on-device or cloud and tells you why.
                </>
              ) : (
                <>
                  Mask first <ArrowRight className="inline h-3.5 w-3.5" aria-hidden /> then send. Simple tasks stay on-device; heavy ones go
                  to the cloud, masked.
                </>
              )}
            </EmptyState>
          )}

          {engine.flushed.length > 0 && (
            <div className="mt-3 space-y-2 border-t border-ink-800 pt-3">
              <div className="text-xs font-medium text-ink-300">Sent from the outbox</div>
              {engine.flushed.slice(0, 3).map((f) => (
                <div key={f.id} className="rounded-xl border border-ink-800 bg-ink-950 px-3 py-2 text-[13px] text-ink-200">
                  <p className="line-clamp-4 whitespace-pre-wrap [overflow-wrap:anywhere]">{f.answer}</p>
                  {!f.restored && <p className="mt-1 text-xs text-ink-500">Tokens kept: this answer was queued in an earlier session.</p>}
                </div>
              ))}
            </div>
          )}
        </section>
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
    </div>
  );
}

function StepTitle({ n, id, title, hint }: { n: number; id: string; title: string; hint: string }) {
  return (
    <div className="flex items-baseline gap-2.5">
      <span className="font-mono text-xs text-ink-500">0{n}</span>
      <div>
        <h2 id={id} className="font-semibold text-ink-100">
          {title}
        </h2>
        <p className="text-xs text-ink-500">{hint}</p>
      </div>
    </div>
  );
}

function MaskingSkeleton() {
  return (
    <div className="relative mt-3 overflow-hidden rounded-xl border border-ink-800 bg-ink-950 p-4" aria-hidden>
      <div className="space-y-3">
        {[92, 78, 85, 60, 88].map((w, i) => (
          <div key={i} className="h-3 rounded bg-ink-800" style={{ width: `${w}%` }} />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-scan bg-gradient-to-r from-transparent via-seal/10 to-transparent" />
    </div>
  );
}

function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="mt-3 flex flex-col items-center justify-center rounded-xl border border-dashed border-ink-700 px-5 py-7 text-center">
      <p className="max-w-xs text-[13px] leading-5 text-ink-400">{children}</p>
    </div>
  );
}
