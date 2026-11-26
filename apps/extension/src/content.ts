// Paste warning for chatgpt.com, gemini.google.com and claude.ai.
// Detection runs locally with Airlock's rules (no model, no network call). The pasted text stays in this
// tab's memory while the toast is shown, and leaves the page only if the user clicks "Open Airlock": it is
// then handed to the side panel through the extension, never over the network. Nothing is stored or logged.
import { DEFAULT_CUSTOM_TERMS } from '@airlock/core';
import { OPEN_WITH_TEXT, type OpenWithTextMessage, type OpenWithTextResponse } from './lib/messages';
import { describeSummary, scanText } from './lib/sensitiveSummary';
import { showToast, type ToastHandle } from './toast';

const SKIPPED_INPUTS = new Set(['password', 'hidden', 'checkbox', 'radio', 'file', 'range', 'color']);

/** True when the paste lands in a text field or a rich-text editor (never a password field). */
function isTextTarget(e: Event): boolean {
  for (const node of e.composedPath()) {
    if (node instanceof HTMLTextAreaElement) return true;
    if (node instanceof HTMLInputElement) return !SKIPPED_INPUTS.has(node.type);
    if (node instanceof HTMLElement && node.isContentEditable) return true;
  }
  return false;
}

const UPDATED = 'Airlock was updated. Reload this page to use it.';

/** Called from the toast's click handler, so Chrome still sees the user gesture when the worker opens the panel. */
function openAirlock(text: string, toast: ToastHandle): void {
  const message: OpenWithTextMessage = { type: OPEN_WITH_TEXT, text };
  try {
    chrome.runtime.sendMessage(message).then(
      (res?: OpenWithTextResponse) => {
        if (res?.ok && res.opened) toast.settle('Opened in the Airlock side panel.', 2500);
        else if (res?.ok) toast.settle('Your text is waiting in Airlock: click the Airlock icon in the toolbar.', 10000, true);
        else toast.settle('Airlock could not take this text. Please try again.', 6000, true);
      },
      () => toast.settle(UPDATED, 8000, true)
    );
  } catch {
    // The extension was reloaded or updated: this page still runs the old content script.
    toast.settle(UPDATED, 8000, true);
  }
}

function onPaste(e: ClipboardEvent): void {
  if (!e.isTrusted || !isTextTarget(e)) return;
  const text = e.clipboardData?.getData('text/plain') ?? '';
  if (!text.trim()) return;
  // Let the page finish the paste first: the scan never delays typing.
  window.setTimeout(() => {
    const summary = scanText(text, { customTerms: DEFAULT_CUSTOM_TERMS });
    if (summary.warn) showToast(describeSummary(summary), (toast) => openAirlock(text, toast));
  }, 0);
}

window.addEventListener('paste', onPaste, true);
