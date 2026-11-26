// In-page Airlock for chatgpt.com, claude.ai and gemini.google.com.
//
// 1. Paste warning: pasted text is scanned locally with Airlock's rules; a toast offers to
//    open it in the side panel. The text leaves the page only on explicit user action.
// 2. Send intercept: Enter key + send-button click are caught, the prompt is sealed LOCALLY
//    (rules + Nano when the page exposes it, tokens mode), the sealed text replaces the
//    textbox content, and only then is the site's own send re-triggered. The site sends
//    only sealed text; raw text never leaves the page except into the side panel after an
//    explicit user action, and is never logged or stored.
// 3. Reply watcher: assistant replies are rehydrated in place (display only) with a subtle
//    green shimmer on restored values; static highlight under reduced motion.
// 4. Fallback: when no textbox selector matches, a "Copy sealed text" panel offers the same
//    local seal + manual copy instead of guessing at the wrong element.
import { DEFAULT_CUSTOM_TERMS, FakeMapper, TokenVault, type GenerateFn } from '@airlock/core';
import { OPEN_WITH_TEXT, SET_BADGE, type OpenWithTextMessage, type OpenWithTextResponse } from './lib/messages';
import { describeSummary, scanText } from './lib/sensitiveSummary';
import { showNotice, showToast, type ToastHandle } from './toast';
import { resolveSite, findFirst, type SiteAdapter } from './sites';
import { attachIntercept, watchForComposer } from './lib/intercept';
import { sealPrompt } from './lib/sealer';
import { createPageNanoGenerate } from './lib/nanoLocal';
import { startReplyWatcher } from './lib/replyWatcher';
import {
  chromeToggleStore,
  isSiteEnabled,
  setSiteEnabled,
  watchSiteEnabled,
  type ToggleStore,
} from './lib/siteToggle';
import { isPillDismissed, setPillDismissed, showPill, type PillHandle } from './lib/pill';
import { showSealFallback, type FallbackHandle } from './lib/sealFallback';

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

// -----------------------------------------------------------------------------
// Send intercept + reply rehydration
// -----------------------------------------------------------------------------

/** Mirrors the per-site state on the toolbar badge ('' = on, 'off' = off). Best effort. */
function reportBadge(enabled: boolean): void {
  try {
    chrome.runtime.sendMessage({ type: SET_BADGE, text: enabled ? '' : 'off' }).catch(() => {});
  } catch {
    // The worker is unreachable (extension reloaded): the badge just stays stale.
  }
}

async function initPageProtection(adapter: SiteAdapter, store: ToggleStore | undefined): Promise<void> {
  let enabled = await isSiteEnabled(adapter.id, store);
  // One vault per page: tokens stay stable across turns, and every reply rehydrates
  // against everything sealed so far. The vault never leaves this page's memory.
  const vault = new TokenVault();
  const fakes = new FakeMapper();
  let nanoGenerate: GenerateFn | undefined;
  try {
    nanoGenerate = await createPageNanoGenerate();
  } catch {
    nanoGenerate = undefined;
  }

  let attached = false;
  let pill: PillHandle | null = null;
  let fallback: FallbackHandle | null = null;
  let composer: Element | null = null;

  startReplyWatcher({
    root: document,
    replySelectors: adapter.replies,
    session: () => ({ vault, fakes }),
    isEnabled: () => enabled,
  });

  const seal = (text: string) =>
    sealPrompt({ text, nanoGenerate, sealMode: 'tokens', customTerms: DEFAULT_CUSTOM_TERMS, vault, fakes });

  const showPillIfWanted = (): void => {
    if (pill) {
      pill.refresh();
      return;
    }
    void isPillDismissed(adapter.id, store).then((dismissed) => {
      if (dismissed || pill) return;
      pill = showPill({
        anchor: () => composer,
        isEnabled: () => enabled,
        onToggle: () => {
          enabled = !enabled;
          void setSiteEnabled(adapter.id, enabled, store).catch(() => {});
          reportBadge(enabled);
          pill?.refresh();
        },
        onDismiss: () => {
          void setPillDismissed(adapter.id, store);
          pill = null;
        },
      });
    });
  };

  const onToggleChanged = (next: boolean): void => {
    enabled = next;
    reportBadge(enabled);
    pill?.refresh();
    if (!enabled && fallback) {
      fallback.close();
      fallback = null;
    } else if (enabled && !attached && !fallback) {
      fallback = showSealFallback({ siteLabel: adapter.label, seal });
    }
  };

  reportBadge(enabled);
  watchSiteEnabled(adapter.id, onToggleChanged);

  watchForComposer(
    document,
    adapter,
    (hit) => {
      attached = true;
      composer = findFirst<Element>(document, adapter.composer)?.node ?? hit.textbox;
      attachIntercept({
        textbox: hit.textbox,
        sendButton: hit.sendButton,
        isEnabled: () => enabled,
        onBeforeSend: async (currentText) => {
          const result = await seal(currentText);
          if (!result.ok) return { blocked: result.reason };
          if (result.entityCount === 0) return null;
          return { sealedText: result.sealedText };
        },
        onBlocked: (reason) => {
          showNotice(reason);
        },
      });
      showPillIfWanted();
    },
    {
      onMissing: () => {
        // No textbox at all: offer the manual seal + copy path instead of guessing.
        if (enabled && !fallback) fallback = showSealFallback({ siteLabel: adapter.label, seal });
        showPillIfWanted();
      },
    }
  );
}

const adapter = resolveSite(window.location.hostname);
if (adapter) {
  initPageProtection(adapter, chromeToggleStore()).catch(() => {
    // Page protection is best effort: the paste warning above still works.
  });
}
