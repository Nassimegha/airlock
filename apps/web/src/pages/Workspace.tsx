import { useMemo, useState } from 'react';
import { ArrowRight, Eye, FileText, Loader2, RotateCcw, ScanLine, Send } from 'lucide-react';
import { SAMPLE_CASES, countByType, type Entity } from '@airlock/core';
import { Answer, MaskedText, ProtectionBadge, RouteBadge } from '@airlock/ui';
import { useSession } from '../lib/session';
import { useAirlock, type ForceRoute } from '../lib/useAirlock';
import StatusBar from '../components/StatusBar';
import PayloadDrawer from '../components/PayloadDrawer';

const ROUTE_CHOICES: { id: ForceRoute; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'local', label: 'On-device' },
  { id: 'cloud', label: 'Cloud' },
];

export default function Workspace() {
  const { nano, user } = useSession();
  const engine = useAirlock();
  const { analysis, masked, display, output } = engine;
  const [text, setText] = useState('');
  const [task, setTask] = useState('');
  const [force, setForce] = useState<ForceRoute>('auto');
  const [drawer, setDrawer] = useState(false);
  const [showMasked, setShowMasked] = useState(false);

  const stale = !!analysis && (analysis.text !== text || analysis.task !== task);
  const canMask = text.trim().length > 0 && !engine.masking;
  const canSend = !!masked && !stale && !engine.running && !engine.masking;
  const visible = useMemo(() => new Set(engine.allow), [engine.allow]);
  const entities: Entity[] = masked ? [...masked.text.entities, ...masked.task.entities] : [];
  const counts = Object.entries(countByType(entities)).sort((a, b) => b[1] - a[1]);
  const tokenCount = new Set(entities.map((e) => e.token)).size;

  const pickSample = (id: string) => {
    const s = SAMPLE_CASES.find((c) => c.id === id)!;
    setText(s.text);
    setTask(s.task);
    engine.reset();
  };

  const onMask = () => engine.mask(text, task);
  const toggle = (e: Entity) => engine.toggleAllow(e.text);

  return (
    <>
      <main className="mx-auto grid w-full max-w-[1440px] flex-1 gap-4 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* 1. Input */}
        <section className="panel flex flex-col p-4" aria-labelledby="input-title">
          <StepTitle n={1} id="input-title" title="Sensitive input" hint="Stays on this device" />
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Sample cases">
            {SAMPLE_CASES.map((s) => (
              <button key={s.id} type="button" onClick={() => pickSample(s.id)} className="btn-ghost h-7 rounded-lg px-2.5 text-xs">
                <FileText className="h-3.5 w-3.5 text-ink-400" aria-hidden />
                {s.label}
              </button>
            ))}
          </div>
          <label htmlFor="input-text" className="label mt-4">
            Text
          </label>
          <textarea
            id="input-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste an email, a note, a contract clause… or pick a sample case above."
            className="field mt-1.5 min-h-[260px] flex-1 resize-y font-[inherit] leading-6 lg:min-h-0"
            spellCheck={false}
          />
          <label htmlFor="input-task" className="label mt-4">
            What should the AI do?
          </label>
          <input
            id="input-task"
            value={task}
            onChange={(e) => setTask(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && canMask && onMask()}
            placeholder="Summarize in 3 bullet points"
            className="field mt-1.5"
          />
          <div className="mt-4 flex items-center gap-2">
            <button type="button" onClick={onMask} disabled={!canMask} className="btn-primary flex-1">
              {engine.masking ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ScanLine className="h-4 w-4" aria-hidden />}
              {engine.masking ? (nano === 'available' ? 'Gemini Nano is reading…' : 'Masking…') : analysis && !stale ? 'Mask again' : 'Mask on device'}
            </button>
            {(text || analysis) && (
              <button
                type="button"
                onClick={() => {
                  setText('');
                  setTask('');
                  engine.reset();
                }}
                className="btn-ghost w-10 px-0"
                aria-label="Clear"
                title="Clear"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </div>
          <p className="mt-2 text-xs text-ink-500">
            {engine.customTerms.length
              ? `Team terms: ${engine.customTerms.slice(0, 4).join(', ')}${engine.customTerms.length > 4 ? '…' : ''}`
              : 'No team terms.'}
            {engine.customTerms.length ? '. ' : ' '}
            {!user && 'Sign in to sync your team policy and keep receipts.'}
          </p>
        </section>

        {/* 2. Masking view */}
        <section className="panel flex flex-col p-4" aria-labelledby="mask-title" aria-busy={engine.masking}>
          <div className="flex items-start gap-3">
            <StepTitle n={2} id="mask-title" title="What leaves the device" hint="Click a token if it is not sensitive" />
            {analysis && <span className="ml-auto"><ProtectionBadge level={analysis.protectionLevel} /></span>}
          </div>
          {engine.masking ? (
            <MaskingSkeleton />
          ) : masked ? (
            <div className={`mt-4 flex flex-1 flex-col transition ${stale ? 'opacity-50' : ''}`}>
              {stale && (
                <p className="mb-3 rounded-lg border border-signal/30 bg-signal-deep px-3 py-2 text-xs text-signal">
                  The text changed. Mask again before sending.
                </p>
              )}
              {analysis?.protectionLevel === 'basic' && (
                <p className="mb-3 rounded-lg border border-ink-700 bg-ink-850 px-3 py-2 text-xs text-ink-300">
                  Basic protection: rules found IDs, phones, emails, cards, bank numbers and known names.
                  {analysis.nanoError ? ' Gemini Nano failed on this text.' : ' Gemini Nano is not available here.'} Check names before sending.
                </p>
              )}
              {display && display.task.originalText.trim() && (
                <div className="mb-3 rounded-xl border border-ink-800 bg-ink-950 px-3 py-2">
                  <div className="text-[11px] uppercase tracking-wider text-ink-500">Task</div>
                  <MaskedText text={display.task.originalText} entities={display.task.entities} visible={visible} onToggle={toggle} />
                </div>
              )}
              <div className="max-h-[52vh] flex-1 overflow-y-auto rounded-xl border border-ink-800 bg-ink-950 px-3 py-2 lg:max-h-none">
                {display && <MaskedText text={display.text.originalText} entities={display.text.entities} visible={visible} onToggle={toggle} />}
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
            </div>
          ) : (
            <EmptyMask />
          )}
        </section>

        {/* 3. Result */}
        <section className="panel flex flex-col p-4" aria-labelledby="result-title" aria-live="polite">
          <StepTitle n={3} id="result-title" title="Answer" hint="Restored on this device" />
          <div className="mt-3 flex items-center gap-2">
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
            <div className="mt-4 flex flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-2">
                <RouteBadge route={output.decision.route} fallback={output.decision.fallback} />
                <span className="font-mono text-[11px] text-ink-500">{output.decision.model}</span>
                <span className="ml-auto font-mono text-xs tabular-nums text-ink-400">{output.latencyMs} ms</span>
              </div>
              <p className="mt-2 text-[13px] text-ink-300">{output.decision.reason}</p>

              {output.error && output.decision.route !== 'outbox' ? (
                <p className="mt-3 rounded-lg border border-alert/40 bg-alert-dim px-3 py-2 text-[13px] text-alert">
                  {output.error === 'leak-check-failed' ? 'Blocked: the leak check found personal data in the payload. Nothing was sent.' : output.error}
                </p>
              ) : null}

              {output.outboxItem && (
                <p className="mt-3 rounded-lg border border-signal/30 bg-signal-deep px-3 py-2 text-[13px] text-signal">
                  Queued in the outbox (masked only). It will be sent and restored when you are back online.
                </p>
              )}

              {output.answer && (
                <>
                  {output.maskedAnswer && (
                    <div className="mt-4 flex items-center justify-end">
                      <button type="button" onClick={() => setShowMasked((v) => !v)} className="text-xs text-ink-400 underline-offset-2 hover:text-ink-200 hover:underline">
                        {showMasked ? 'Show restored answer' : 'Show what the cloud answered'}
                      </button>
                    </div>
                  )}
                  <div className="mt-2 max-h-[60vh] flex-1 overflow-y-auto break-words rounded-xl border border-ink-800 bg-ink-950 px-3 py-2.5 text-[14.5px] leading-7 text-ink-200">
                    {showMasked && output.maskedAnswer ? <Answer text={output.maskedAnswer} tokens /> : <Answer text={output.answer} />}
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
                      <a href={s.uri} target="_blank" rel="noreferrer" className="text-sky underline-offset-2 hover:underline">
                        {s.title || s.uri}
                      </a>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-ink-800 pt-3">
                <button type="button" onClick={() => setDrawer(true)} className="btn-ghost h-8 px-3 text-xs">
                  <Eye className="h-3.5 w-3.5" aria-hidden /> What Google saw
                </button>
                <span className="text-xs text-ink-500">
                  {output.receipt ? (user ? 'Privacy receipt saved (counts + hash only).' : 'Sign in to keep a privacy receipt.') : null}
                  {engine.receiptError && <span className="text-alert"> Receipt not saved: {engine.receiptError}</span>}
                </span>
              </div>
            </div>
          ) : (
            <EmptyResult ready={!!masked && !stale} />
          )}

          {engine.flushed.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-ink-800 pt-3">
              <div className="text-xs font-medium text-ink-300">Sent from the outbox</div>
              {engine.flushed.slice(0, 3).map((f) => (
                <div key={f.id} className="rounded-xl border border-ink-800 bg-ink-950 px-3 py-2 text-[13px] text-ink-200">
                  <p className="line-clamp-4 whitespace-pre-wrap">{f.answer}</p>
                  {!f.restored && <p className="mt-1 text-xs text-ink-500">Tokens kept: this answer was queued in an earlier session.</p>}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <StatusBar piiMasked={engine.stats.piiMasked} cloudAvoided={engine.stats.cloudAvoided} queued={engine.queued.length} />
      {drawer && output && <PayloadDrawer output={output} onClose={() => setDrawer(false)} />}
    </>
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
    <div className="relative mt-4 flex-1 overflow-hidden rounded-xl border border-ink-800 bg-ink-950 p-4" aria-hidden>
      <div className="space-y-3">
        {[92, 78, 85, 60, 88, 70].map((w, i) => (
          <div key={i} className="h-3 rounded bg-ink-800" style={{ width: `${w}%` }} />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-scan bg-gradient-to-r from-transparent via-seal/10 to-transparent" />
    </div>
  );
}

function EmptyMask() {
  return (
    <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-ink-700 px-6 py-12 text-center">
      <p className="max-w-xs text-sm text-ink-400">
        Masked text appears here. Names, national IDs, passports, bank accounts, cards, phones, emails, health data and amounts become tokens
        like{' '}
        <span className="token">PERSON_1</span>.
      </p>
    </div>
  );
}

function EmptyResult({ ready }: { ready: boolean }) {
  return (
    <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-ink-700 px-6 py-12 text-center">
      <p className="max-w-xs text-sm text-ink-400">
        {ready ? (
          <>
            Ready. Press <span className="text-ink-200">Send</span>: the router picks on-device or cloud and tells you why.
          </>
        ) : (
          <>
            Mask first <ArrowRight className="inline h-3.5 w-3.5" aria-hidden /> then send. Simple tasks stay on-device; heavy ones go to the cloud, masked.
          </>
        )}
      </p>
    </div>
  );
}
