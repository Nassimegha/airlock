// The Airlock chamber: the narrow center zone between Your side and the AI side. It shows
// the sealed text, the vault count and a static "PII sent: 0" counter, and it is where the
// 4-step motion happens: doors close, items frost into chips, the sealed packet travels out.
import type { ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Inbox, Lock, OctagonX, Vault } from 'lucide-react';
import { isStructuredType, type Entity, type MaskedView, type SealMode } from '@airlock/core';
import { Button, Chip, FOCUS_RING, Icon, Skeleton, TokenPill } from '@airlock/ui';
import { EASE_OUT, MAX_STAGGER, REDUCED_FADE, SPRING_UI, STAGGER_MS } from '../lib/motion';

export type ChamberPhase = 'idle' | 'seal' | 'pass' | 'return';

/** The six states every zone designs for (spec 5.2). */
export type ZoneState = 'empty' | 'loading' | 'ready' | 'working' | 'error' | 'blocked';

const fold = (s: string): string => s.toLowerCase().trim();

/** A sealed entity shown as its fake stand-in (fake mode mirrors TokenPill tones). */
function FakePill({
  fake,
  type,
  locked,
  onToggle,
  title,
}: {
  fake: string;
  type: string;
  locked: boolean;
  onToggle?: () => void;
  title: string;
}) {
  const cls = 'mono-tabular inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-semibold';
  if (locked || !onToggle) {
    return (
      <span title={title} aria-label={`${fake} (${type}), always masked`} className={`${cls} cursor-default border-local/30 bg-local-soft text-inkwell`}>
        <Icon icon={Lock} size="xs" />
        {fake}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onToggle}
      title={title}
      aria-label={`${fake} (${type}), sealed. Activate to reveal it.`}
      className={`${cls} border-cloud/30 bg-cloud-soft text-inkwell transition duration-fast ease-airlock hover:border-cloud ${FOCUS_RING}`}
    >
      {fake}
    </button>
  );
}

/** Light-theme sealed text: sealed spans as pills, allowed spans as plain clickable text. */
function SealedText({
  originalText,
  entities,
  sealMode,
  allow,
  onToggle,
}: {
  originalText: string;
  entities: Entity[];
  sealMode: SealMode;
  allow: Set<string>;
  onToggle: (e: Entity) => void;
}) {
  const parts: ReactNode[] = [];
  let cursor = 0;
  const sorted = [...entities].sort((a, b) => a.start - b.start);
  sorted.forEach((e, i) => {
    if (e.start < cursor) return;
    if (e.start > cursor) parts.push(<span key={`t${i}`}>{originalText.slice(cursor, e.start)}</span>);
    const shown = allow.has(fold(e.text));
    const locked = isStructuredType(e.type);
    if (shown) {
      parts.push(
        <button
          key={`e${i}`}
          type="button"
          onClick={() => onToggle(e)}
          title="Visible to the cloud. Select to seal it again."
          className={`rounded px-0.5 underline decoration-warn decoration-dashed underline-offset-4 transition duration-fast ease-airlock hover:bg-warn-soft ${FOCUS_RING}`}
        >
          {e.text}
        </button>
      );
    } else if (sealMode === 'fakes' && e.fake) {
      parts.push(
        <FakePill
          key={`e${i}`}
          fake={e.fake}
          type={e.type}
          locked={locked}
          onToggle={locked ? undefined : () => onToggle(e)}
          title={locked ? `${e.type}: always sealed` : `${e.type}: sealed as a stand-in. Select if this is not sensitive.`}
        />
      );
    } else {
      parts.push(
        <TokenPill
          key={`e${i}`}
          token={e.token}
          type={e.type}
          locked={locked}
          onToggle={locked ? undefined : () => onToggle(e)}
          title={locked ? `${e.type}: always sealed` : `${e.type}: sealed. Select if this is not sensitive.`}
        />
      );
    }
    cursor = e.end;
  });
  if (cursor < originalText.length) parts.push(<span key="end">{originalText.slice(cursor)}</span>);
  return <div className="whitespace-pre-wrap break-words text-[14px] leading-7 text-inkwell">{parts}</div>;
}

export function Chamber({
  phase,
  zone,
  masked,
  sealMode,
  fakeMode,
  onFakeModeChange,
  allow,
  onToggle,
  error,
  onRetry,
  stale,
  queuedCount,
}: {
  phase: ChamberPhase;
  zone: ZoneState;
  masked: MaskedView | null;
  sealMode: SealMode;
  fakeMode: boolean;
  onFakeModeChange: (v: boolean) => void;
  allow: Set<string>;
  onToggle: (e: Entity) => void;
  /** Exact leak-block reason, shown in the error state. */
  error: string | null;
  onRetry: () => void;
  stale: boolean;
  queuedCount: number;
}) {
  const reduceMotion = useReducedMotion();
  const doorsClosed = phase === 'seal';
  const entities = masked ? [...masked.task.entities, ...masked.text.entities] : [];
  const tokenCount = new Set(entities.map((e) => e.token)).size;
  const vaultCount = masked ? masked.vault.size : 0;
  const frostChips = entities.slice(0, MAX_STAGGER);
  const frostOverflow = entities.length - frostChips.length;
  const busy = zone === 'loading' || zone === 'working';

  return (
    <section
      aria-labelledby="chamber-title"
      aria-busy={busy}
      className="glass-frost relative flex min-h-[320px] flex-col overflow-hidden rounded-card p-4 lg:min-h-0"
    >
      <div className="flex items-center gap-2">
        <Icon icon={Vault} size="sm" className="text-inkwell-soft" />
        <h2 id="chamber-title" className="eyebrow text-inkwell-soft">
          Airlock chamber
        </h2>
      </div>

      <div className="mt-3 inline-flex rounded-input border border-inkwell/15 bg-paper-elev p-0.5" role="radiogroup" aria-label="Seal mode">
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

      <div className="relative mt-3 flex-1">
        {zone === 'empty' && (
          <div className="flex h-full min-h-[180px] flex-col items-center justify-center rounded-input border border-dashed border-inkwell/20 px-4 py-8 text-center">
            <p className="text-sm font-medium text-inkwell">Nothing sealed yet.</p>
            <p className="mt-1 text-[13px] leading-relaxed text-inkwell-soft">
              Write on your side, then press Seal on device. Masked text lands here.
            </p>
          </div>
        )}

        {busy && (
          <div className="space-y-2" aria-label={phase === 'seal' ? 'Sealing' : 'Loading sealed text'}>
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-2/3" />
            <p className="pt-1 text-[13px] text-inkwell-soft">
              {phase === 'seal' ? 'Sealing on this device…' : 'Loading the sealed text…'}
            </p>
          </div>
        )}

        {zone === 'ready' && masked && (
          <div className={stale ? 'opacity-60' : undefined}>
            {stale && (
              <p className="mb-2 rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-xs text-inkwell">
                The text changed. Seal again before sending.
              </p>
            )}
            {masked.task.originalText.trim() && (
              <div className="mb-2 rounded-input bg-paper px-3 py-2">
                <div className="eyebrow text-inkwell-faint">Task</div>
                <SealedText
                  originalText={masked.task.originalText}
                  entities={masked.task.entities}
                  sealMode={sealMode}
                  allow={allow}
                  onToggle={onToggle}
                />
              </div>
            )}
            <div className="max-h-[46vh] overflow-y-auto rounded-input bg-paper px-3 py-2 lg:max-h-[52vh]">
              <SealedText
                originalText={masked.text.originalText}
                entities={masked.text.entities}
                sealMode={sealMode}
                allow={allow}
                onToggle={onToggle}
              />
            </div>
            <p className="mt-2 text-xs text-inkwell-soft">
              {entities.length} item{entities.length === 1 ? '' : 's'} sealed
              {sealMode === 'fakes' ? ' as realistic stand-ins' : ` as ${tokenCount} token${tokenCount === 1 ? '' : 's'}`}{' '}
              · vault holds {vaultCount}
            </p>
          </div>
        )}

        {zone === 'error' && (
          <div role="alert" className="rounded-input border border-danger/30 bg-danger/10 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-danger">
              <Icon icon={OctagonX} size="sm" />
              The message was blocked.
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-inkwell">
              {error ?? 'The leak check found personal data in the payload. Nothing was sent.'}
            </p>
            <div className="mt-3">
              <Button variant="ghost" onClick={onRetry}>
                Seal again
              </Button>
            </div>
          </div>
        )}

        {zone === 'blocked' && (
          <div className="rounded-input border border-warn/40 bg-warn-soft p-4">
            <Chip tone="warn" icon={Inbox}>
              Queued (sealed)
            </Chip>
            <p className="mt-2 text-[13px] leading-relaxed text-inkwell">
              You are offline, so {queuedCount > 1 ? `${queuedCount} sealed requests are` : 'the sealed request is'} waiting
              in the outbox. {queuedCount > 1 ? 'They will' : 'It will'} be sent when you are back online.
            </p>
          </div>
        )}

        {/* Frost overlay: the first chips blur and morph into sealed chips, staggered. */}
        <AnimatePresence>
          {phase === 'seal' && frostChips.length > 0 && (
            <motion.div
              key="frost"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 flex flex-wrap content-center items-center justify-center gap-1.5 overflow-hidden rounded-input bg-paper-elev/60 p-3"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.18 } }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
            >
              {frostChips.map((e, i) => (
                <motion.span
                  key={`${e.token}-${i}`}
                  className="mono-tabular inline-flex items-center rounded-md border border-local/30 bg-local-soft px-1.5 py-0.5 text-xs font-semibold text-inkwell"
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, filter: 'blur(0px)' }}
                  animate={
                    reduceMotion
                      ? { opacity: 1, transition: REDUCED_FADE }
                      : {
                          opacity: 1,
                          filter: ['blur(0px)', 'blur(6px)', 'blur(0px)'],
                          transition: { duration: 0.5, delay: (i * STAGGER_MS) / 1000, ease: EASE_OUT },
                        }
                  }
                >
                  {sealMode === 'fakes' && e.fake ? e.fake : e.token.replace(/^\[|\]$/g, '')}
                </motion.span>
              ))}
              {frostOverflow > 0 && (
                <span className="w-full text-center text-xs text-inkwell-soft">
                  +{frostOverflow} more sealed instantly
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sealed packet: flies to the AI side by shared layout id during the Pass step. */}
        <AnimatePresence>
          {phase === 'pass' && (
            <motion.div
              key="packet"
              layoutId="airlock-packet"
              transition={reduceMotion ? REDUCED_FADE : SPRING_UI}
              className="absolute inset-x-0 top-0 z-20 rounded-input border border-cloud/30 bg-cloud-soft p-3"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
            >
              <p className="text-xs font-semibold text-inkwell">Sealed message on its way</p>
              <p className="mono-tabular mt-0.5 text-inkwell-soft">
                {entities.length} sealed · PII sent: 0
              </p>
              <div className="alk-pass-track mt-2" aria-hidden="true">
                <motion.div
                  className="h-full w-full origin-left bg-cloud"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1, transition: { duration: 0.6, ease: EASE_OUT } }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Two vertical glass doors. Closed during Seal, open otherwise. */}
        <motion.div
          aria-hidden="true"
          className="glass-clear pointer-events-none absolute inset-y-0 left-0 z-10 w-1/2 rounded-l-input border-r border-white/70"
          initial={false}
          animate={{ x: doorsClosed ? '0%' : '-104%' }}
          transition={reduceMotion ? REDUCED_FADE : SPRING_UI}
        />
        <motion.div
          aria-hidden="true"
          className="glass-clear pointer-events-none absolute inset-y-0 right-0 z-10 w-1/2 rounded-r-input border-l border-white/70"
          initial={false}
          animate={{ x: doorsClosed ? '0%' : '104%' }}
          transition={reduceMotion ? REDUCED_FADE : SPRING_UI}
        />
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-inkwell/10 pt-3">
        <span className="mono-tabular text-inkwell-soft">vault {vaultCount}</span>
        <span className="mono-tabular text-inkwell">PII sent: 0</span>
      </div>
    </section>
  );
}
