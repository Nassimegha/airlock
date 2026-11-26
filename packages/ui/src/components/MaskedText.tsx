import { STRUCTURED_TYPES, type Entity, type SealMode } from '@airlock/core';
import { FOCUS_RING } from '../a11y';
import { TokenPill } from './TokenPill';

const LOCKED = STRUCTURED_TYPES;

/**
 * Shows exactly what leaves the device: sealed spans as pills, the rest as plain text.
 * Selecting a pill reveals it (the user says "this is not sensitive"); structured
 * identifiers stay locked. In fake mode sealed spans show their stand-in text.
 */
export function MaskedText({
  text,
  entities,
  visible,
  onToggle,
  sealMode = 'tokens',
}: {
  text: string;
  entities: Entity[];
  visible: Set<string>;
  onToggle?: (e: Entity) => void;
  sealMode?: SealMode;
}) {
  const parts: JSX.Element[] = [];
  let cursor = 0;
  const sorted = [...entities].sort((a, b) => a.start - b.start);
  sorted.forEach((e, i) => {
    if (e.start < cursor) return;
    if (e.start > cursor) parts.push(<span key={`t${i}`}>{text.slice(cursor, e.start)}</span>);
    const shown = visible.has(e.text.toLowerCase().trim());
    const locked = LOCKED.includes(e.type);
    const label = locked
      ? `${e.type}: always sealed`
      : shown
        ? 'Visible to the cloud. Select to seal it again.'
        : `${e.type}: sealed. Select if this is not sensitive`;
    parts.push(
      shown ? (
        <button
          key={`e${i}`}
          type="button"
          onClick={() => onToggle?.(e)}
          title={label}
          className={`rounded px-0.5 underline decoration-warn decoration-dashed underline-offset-4 transition duration-fast ease-airlock hover:bg-warn-soft ${FOCUS_RING}`}
        >
          {e.text}
        </button>
      ) : sealMode === 'fakes' && e.fake ? (
        locked || !onToggle ? (
          <span
            key={`e${i}`}
            title={`${e.type}: always sealed`}
            aria-label={`${e.fake} (${e.type}), always masked`}
            className="mono-tabular inline-flex cursor-default items-center gap-1 rounded-md border border-local/30 bg-local-soft px-1.5 py-0.5 font-semibold text-inkwell"
          >
            {e.fake}
          </span>
        ) : (
          <button
            key={`e${i}`}
            type="button"
            onClick={() => onToggle(e)}
            title={`${e.type}: sealed as a stand-in. Select if this is not sensitive.`}
            aria-label={`${e.fake} (${e.type}), sealed. Activate to reveal it.`}
            className={`mono-tabular inline-flex items-center gap-1 rounded-md border border-cloud/30 bg-cloud-soft px-1.5 py-0.5 font-semibold text-inkwell transition duration-fast ease-airlock hover:border-cloud ${FOCUS_RING}`}
          >
            {e.fake}
          </button>
        )
      ) : (
        <TokenPill
          key={`e${i}`}
          token={e.token}
          type={e.type}
          locked={locked}
          onToggle={locked || !onToggle ? undefined : () => onToggle(e)}
          title={label}
        />
      )
    );
    cursor = e.end;
  });
  if (cursor < text.length) parts.push(<span key="end">{text.slice(cursor)}</span>);
  return <div className="whitespace-pre-wrap break-words text-[14px] leading-7 text-inkwell">{parts}</div>;
}
