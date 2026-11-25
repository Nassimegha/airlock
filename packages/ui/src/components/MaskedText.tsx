import type { Entity, EntityType } from '@airlock/core';

const LOCKED: EntityType[] = ['EMAIL', 'PHONE', 'IBAN', 'RIB', 'CIN'];

/**
 * Shows exactly what leaves the device: masked spans as tokens, the rest as plain text.
 * Clicking a token reveals it (the user says "this is not sensitive"); identifiers stay locked.
 */
export function MaskedText({
  text,
  entities,
  visible,
  onToggle,
}: {
  text: string;
  entities: Entity[];
  visible: Set<string>;
  onToggle?: (e: Entity) => void;
}) {
  const parts: JSX.Element[] = [];
  let cursor = 0;
  entities.forEach((e, i) => {
    if (e.start > cursor) parts.push(<span key={`t${i}`}>{text.slice(cursor, e.start)}</span>);
    const shown = visible.has(e.text.toLowerCase().trim());
    const locked = LOCKED.includes(e.type);
    const label = locked
      ? `${e.type}: always masked`
      : shown
        ? 'Visible to the cloud. Click to mask it again.'
        : `${e.type}: click if this is not sensitive`;
    parts.push(
      shown ? (
        <button
          key={`e${i}`}
          type="button"
          onClick={() => onToggle?.(e)}
          title={label}
          className="rounded px-0.5 underline decoration-dashed decoration-alert/70 underline-offset-4 hover:bg-ink-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-seal"
        >
          {e.text}
        </button>
      ) : (
        <button
          key={`e${i}`}
          type="button"
          disabled={locked || !onToggle}
          onClick={() => onToggle?.(e)}
          title={label}
          aria-label={`${e.token} (${e.type})`}
          className="token mx-px align-baseline transition enabled:hover:border-signal disabled:cursor-default focus-visible:outline focus-visible:outline-2 focus-visible:outline-seal"
        >
          {e.token.replace(/^\[|\]$/g, '')}
        </button>
      )
    );
    cursor = e.end;
  });
  if (cursor < text.length) parts.push(<span key="end">{text.slice(cursor)}</span>);
  return <div className="whitespace-pre-wrap break-words text-[14.5px] leading-7 text-ink-200">{parts}</div>;
}
