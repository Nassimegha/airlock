// Reply watcher: observes the assistant reply DOM and rehydrates streamed text in place.
// Only elements inside the adapter's reply containers are touched (never the user's own
// bubbles, so restored text can never be re-sent). Restored values get a subtle green
// shimmer span; the text stays readable throughout, and under prefers-reduced-motion the
// span is a static highlight. Settled spans are never re-animated.
import { rehydrateDetailed, type FakeMapper, type TokenVault } from '@airlock/core';

export const RESTORED_CLASS = 'airlock-restored';
const STYLE_ID = 'airlock-rehydrate-style';
/** Nodes processed per batch; streaming appends faster than this simply wait a batch. */
export const MAX_BATCH_NODES = 300;

const CSS = `
.${RESTORED_CLASS} {
  background: linear-gradient(100deg, rgba(14, 159, 110, 0.16) 20%, rgba(14, 159, 110, 0.38) 40%, rgba(14, 159, 110, 0.16) 60%);
  background-size: 200% 100%;
  border-radius: 3px;
  padding: 0 1px;
  color: inherit;
  animation: airlock-shimmer 600ms ease-out 1;
}
@keyframes airlock-shimmer {
  from { background-position: 100% 0; }
  to { background-position: -100% 0; }
}
@media (prefers-reduced-motion: reduce) {
  .${RESTORED_CLASS} { animation: none; background: rgba(14, 159, 110, 0.22); }
}
`;

export interface RestoredSegment {
  text: string;
  restored: boolean;
}

interface Range {
  start: number;
  end: number;
}

/**
 * Splits rehydrated text into plain and restored segments by locating the known original
 * values (longest first, so "Example 100 (1)" wins over "Example 100"). Pure: unit-tested.
 */
export function splitRestored(restoredText: string, values: readonly string[]): RestoredSegment[] {
  const needles = [...new Set(values)].filter((v) => v && v.trim().length >= 2);
  if (!needles.length || !restoredText) return [{ text: restoredText, restored: false }];
  const ranges: Range[] = [];
  for (const needle of needles) {
    let from = 0;
    for (;;) {
      const at = restoredText.indexOf(needle, from);
      if (at === -1) break;
      ranges.push({ start: at, end: at + needle.length });
      from = at + needle.length;
    }
  }
  ranges.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const accepted: Range[] = [];
  for (const r of ranges) {
    const last = accepted[accepted.length - 1];
    if (!last || r.start >= last.end) accepted.push(r);
  }
  const out: RestoredSegment[] = [];
  let cursor = 0;
  for (const r of accepted) {
    if (r.start > cursor) out.push({ text: restoredText.slice(cursor, r.start), restored: false });
    out.push({ text: restoredText.slice(r.start, r.end), restored: true });
    cursor = r.end;
  }
  if (cursor < restoredText.length) out.push({ text: restoredText.slice(cursor), restored: false });
  return out;
}

/** Smallest mutation-record surface the batcher needs (testable with fakes). */
export interface MutationLike {
  type: string;
  target: unknown;
  addedNodes: ArrayLike<unknown>;
}

/**
 * Collects candidate nodes from mutation records (added nodes + changed text targets),
 * de-duplicated and capped. Pure: unit-tested.
 */
export function collectBatchNodes(records: readonly MutationLike[], max = MAX_BATCH_NODES): unknown[] {
  const out: unknown[] = [];
  const seen = new Set<unknown>();
  const push = (node: unknown): void => {
    if (node === null || node === undefined || seen.has(node) || out.length >= max) return;
    seen.add(node);
    out.push(node);
  };
  for (const record of records) {
    if (record.type === 'childList') {
      for (let i = 0; i < record.addedNodes.length; i++) push(record.addedNodes[i]);
    } else if (record.type === 'characterData') {
      push(record.target);
    }
  }
  return out;
}

export interface WatchSession {
  vault: TokenVault;
  fakes?: FakeMapper;
}

export interface ReplyWatcherOptions {
  root: Document | Element;
  replySelectors: readonly string[];
  session: () => WatchSession;
  isEnabled: () => boolean;
}

function ensureStyle(doc: Document): void {
  try {
    if (doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    (doc.head ?? doc.documentElement).append(style);
  } catch {
    // A strict page CSP can block the <style> element; restored spans still carry an
    // inline static tint below, so the highlight degrades instead of disappearing.
  }
}

function validSelectors(selectors: readonly string[]): string[] {
  const probe = document.createElement('div');
  return selectors.filter((s) => {
    try {
      probe.querySelector(s);
      return true;
    } catch {
      return false;
    }
  });
}

export function startReplyWatcher(opts: ReplyWatcherOptions): { stop: () => void } {
  const doc = opts.root instanceof Document ? opts.root : opts.root.ownerDocument;
  const union = validSelectors(opts.replySelectors).join(',');
  ensureStyle(doc);

  const isSettled = (node: Node): boolean =>
    node instanceof Element &&
    (node.classList.contains(RESTORED_CLASS) || node.closest(`.${RESTORED_CLASS}`) !== null);

  const inScope = (node: Node): boolean => {
    if (!union) return true;
    const el = node instanceof Element ? node : node.parentElement;
    if (!el) return false;
    try {
      return el.closest(union) !== null;
    } catch {
      return true;
    }
  };

  const processTextNode = (node: Text, session: WatchSession): void => {
    const data = node.data;
    if (!data || data.length < 3) return;
    if (node.parentElement?.closest(`.${RESTORED_CLASS}`)) return;
    const { text, restored } = rehydrateDetailed(data, session.vault, session.fakes);
    if (restored === 0 || text === data) return;
    const values: string[] = session.vault.values().map((v) => v.value);
    if (session.fakes) {
      for (const fake of session.fakes.list()) {
        const original = session.fakes.fromFake(fake);
        if (original) values.push(original.value);
      }
    }
    const fragment = doc.createDocumentFragment();
    for (const part of splitRestored(text, values)) {
      if (!part.restored) {
        fragment.append(doc.createTextNode(part.text));
      } else {
        const span = doc.createElement('span');
        span.className = RESTORED_CLASS;
        span.setAttribute('data-airlock', 'settled');
        // Static tint when the page CSP blocks the <style> element above.
        span.style.backgroundColor = 'rgba(14, 159, 110, 0.22)';
        span.textContent = part.text;
        fragment.append(span);
      }
    }
    node.replaceWith(fragment);
  };

  const processNode = (node: Node, session: WatchSession): void => {
    if (isSettled(node) || !inScope(node)) return;
    if (node instanceof Text) {
      processTextNode(node, session);
      return;
    }
    if (!(node instanceof Element)) return;
    if (node.id === STYLE_ID) return;
    const walker = doc.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    while (walker.nextNode()) texts.push(walker.currentNode as Text);
    for (const t of texts) processTextNode(t, session);
  };

  let queue: MutationRecord[] = [];
  let scheduled = false;
  const flush = (): void => {
    scheduled = false;
    if (!opts.isEnabled()) {
      queue = [];
      return;
    }
    const records = queue;
    queue = [];
    const session = opts.session();
    for (const node of collectBatchNodes(records)) {
      if (node instanceof Node) {
        try {
          processNode(node, session);
        } catch {
          // One bad node never stops the batch.
        }
      }
    }
  };

  const observer = new MutationObserver((records) => {
    if (!opts.isEnabled()) return;
    queue.push(...records);
    if (!scheduled) {
      scheduled = true;
      queueMicrotask(flush);
    }
  });

  // Sweep once: the reply may already be rendered when the watcher starts.
  try {
    const start: Node | null = opts.root instanceof Document ? opts.root.documentElement : opts.root;
    if (start) processNode(start, opts.session());
  } catch {
    // The observer below still catches future replies.
  }

  observer.observe(opts.root, { childList: true, characterData: true, subtree: true });
  return { stop: () => observer.disconnect() };
}
