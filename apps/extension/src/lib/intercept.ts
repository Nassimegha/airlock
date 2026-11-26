// Send interception: Enter key + send-button click are caught in the capture phase,
// the prompt is sealed locally, the sealed text replaces the textbox content, and only
// then is the site's own send re-triggered. The site therefore sends sealed text with
// its normal flow (history, retries, and streaming all keep working).
import { findFirst, type SelectorRoot, type SiteAdapter } from '../sites/types';
import { isSendEnter, readTextbox, writeTextbox } from './textbox';

/** Outcome of the seal step for one send. Null means "nothing to seal, send as is". */
export type BeforeSendResult = { sealedText: string } | { blocked: string } | null;

export interface InterceptOptions {
  textbox: Element;
  sendButton: Element | null;
  isEnabled: () => boolean;
  onBeforeSend: (currentText: string) => Promise<BeforeSendResult>;
  onBlocked: (reason: string) => void;
  onSealed?: (sealedText: string) => void;
}

export interface InterceptHandle {
  detach: () => void;
}

export function attachIntercept(opts: InterceptOptions): InterceptHandle {
  const { textbox, sendButton } = opts;
  let sealing = false;
  let programmatic = false;

  const resubmit = (): void => {
    programmatic = true;
    try {
      if (sendButton instanceof HTMLElement) {
        sendButton.click();
      } else {
        // No send button: re-dispatch Enter as a best effort (sites may ignore untrusted keys).
        textbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      }
    } finally {
      programmatic = false;
    }
  };

  const handleSend = (): void => {
    if (sealing) return;
    const current = readTextbox(textbox);
    if (!current.trim()) {
      resubmit();
      return;
    }
    sealing = true;
    opts
      .onBeforeSend(current)
      .then((result) => {
        if (result && 'blocked' in result) {
          opts.onBlocked(result.blocked);
          return;
        }
        if (result) {
          writeTextbox(textbox, result.sealedText);
          opts.onSealed?.(result.sealedText);
        }
        resubmit();
      })
      .catch(() => {
        // Sealing crashed: never leak the raw prompt, so the send is dropped and the user is told.
        opts.onBlocked('Airlock could not seal this prompt, so it was not sent. Please try again.');
      })
      .finally(() => {
        sealing = false;
      });
  };

  // Document-level capture listeners: at the target itself listeners fire in registration
  // order (the site registered first), so only an ancestor's capture listener is
  // guaranteed to run before the site's own Enter/submit handling.
  const doc = textbox.ownerDocument ?? document;

  const onKeyDown = (e: Event): void => {
    if (!(e instanceof KeyboardEvent)) return;
    if (!e.composedPath().includes(textbox)) return;
    if (programmatic || !opts.isEnabled()) return;
    if (!e.isTrusted) return;
    if (!isSendEnter(e)) return;
    e.preventDefault();
    e.stopPropagation();
    handleSend();
  };

  const onClick = (e: Event): void => {
    if (!(e instanceof MouseEvent)) return;
    if (!sendButton || !e.composedPath().includes(sendButton)) return;
    if (programmatic || !opts.isEnabled()) return;
    if (!e.isTrusted) return;
    e.preventDefault();
    e.stopPropagation();
    handleSend();
  };

  doc.addEventListener('keydown', onKeyDown, true);
  if (sendButton) doc.addEventListener('click', onClick, true);

  return {
    detach: () => {
      doc.removeEventListener('keydown', onKeyDown, true);
      if (sendButton) doc.removeEventListener('click', onClick, true);
    },
  };
}

export interface ComposerHit {
  textbox: Element;
  sendButton: Element | null;
  /** Which textbox selector matched (0 = precise, higher = fallback). */
  textboxIndex: number;
}

function findComposerOnce(root: SelectorRoot, adapter: SiteAdapter): ComposerHit | null {
  const box = findFirst<Element>(root, adapter.textbox);
  if (!box) return null;
  const send = findFirst<Element>(root, adapter.send);
  return { textbox: box.node, sendButton: send?.node ?? null, textboxIndex: box.index };
}

export interface ComposerWatch {
  stop: () => void;
}

/**
 * Chat apps render late: check now, then poll until the composer appears or the timeout
 * passes. Calls onFound at most once; calls onMissing once when the timeout passes
 * without a match (the caller then shows the "Copy sealed text" fallback).
 */
export function watchForComposer(
  root: SelectorRoot,
  adapter: SiteAdapter,
  onFound: (hit: ComposerHit) => void,
  opts: { onMissing?: () => void; timeoutMs?: number; pollMs?: number } = {}
): ComposerWatch {
  const timeoutMs = opts.timeoutMs ?? 20000;
  const pollMs = opts.pollMs ?? 500;
  const started = Date.now();
  let done = false;
  let timer = 0;

  const check = (): void => {
    if (done) return;
    const hit = findComposerOnce(root, adapter);
    if (hit) {
      done = true;
      window.clearTimeout(timer);
      onFound(hit);
      return;
    }
    if (Date.now() - started >= timeoutMs) {
      done = true;
      window.clearTimeout(timer);
      opts.onMissing?.();
      return;
    }
    timer = window.setTimeout(check, pollMs);
  };

  check();
  return {
    stop: () => {
      done = true;
      window.clearTimeout(timer);
    },
  };
}
