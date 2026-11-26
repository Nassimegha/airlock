// Text input with live entity highlights. The highlight overlay technique: a backdrop div
// renders the same text with highlighted spans behind a transparent textarea with identical
// font, metrics and padding, scroll-synced. Never contentEditable (caret and IME bugs).
import { useRef } from 'react';
import type { Detection, EntityType } from '@airlock/core';

export interface HighlightSegment {
  text: string;
  type?: EntityType;
}

/**
 * Splits text into plain and highlighted segments. Detections are clamped to the text,
 * sorted, and overlapping spans are skipped (the earliest span wins).
 */
export function highlightSegments(text: string, detections: readonly Detection[]): HighlightSegment[] {
  if (!text) return [];
  const sorted = [...detections]
    .filter((d) => d.end > d.start)
    .map((d) => ({ ...d, start: Math.max(0, d.start), end: Math.min(text.length, d.end) }))
    .filter((d) => d.end > d.start)
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const out: HighlightSegment[] = [];
  let cursor = 0;
  for (const d of sorted) {
    if (d.start < cursor) continue;
    if (d.start > cursor) out.push({ text: text.slice(cursor, d.start) });
    out.push({ text: text.slice(d.start, d.end), type: d.type });
    cursor = d.end;
  }
  if (cursor < text.length) out.push({ text: text.slice(cursor) });
  return out;
}

export function HighlightEditor({
  id,
  label,
  value,
  onChange,
  detections,
  placeholder,
  describedBy,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  detections: readonly Detection[];
  placeholder: string;
  describedBy?: string;
}) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const segments = highlightSegments(value, detections);

  const syncScroll = () => {
    const area = areaRef.current;
    const back = backRef.current;
    if (area && back) {
      back.scrollTop = area.scrollTop;
      back.scrollLeft = area.scrollLeft;
    }
  };

  return (
    <div className="alk-editor">
      <div ref={backRef} className="alk-backdrop alk-field" aria-hidden="true">
        <div className="alk-backdrop-inner">
          {segments.map((s, i) =>
            s.type ? (
              <span key={i} className="alk-hl">
                {s.text}
                <span className="alk-hl-tag">{s.type}</span>
              </span>
            ) : (
              <span key={i}>{s.text}</span>
            )
          )}
          {/* Zero-width space keeps a trailing newline the same height in both layers. */}
          {'\u200b'}
        </div>
      </div>
      <textarea
        ref={areaRef}
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onScroll={syncScroll}
        placeholder={placeholder}
        aria-label={label}
        aria-describedby={describedBy}
        spellCheck={false}
        className="alk-textarea alk-field"
      />
    </div>
  );
}
