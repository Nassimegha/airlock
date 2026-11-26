// Airlock service worker: context menu, toolbar icon, and the hand-off of a page's text to the side panel.
// Text travels only inside the browser (runtime messaging, then chrome.storage.session, kept in memory).
// This worker makes no network call and never logs the text.
import {
  MENU_ID,
  PENDING_KEY,
  isOpenWithTextMessage,
  isSetBadgeMessage,
  makePending,
  type OpenWithTextResponse,
  type PendingVia,
} from './lib/messages';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_ID, title: 'Protect with Airlock', contexts: ['selection'] });
  });
});

// Clicking the toolbar icon opens the side panel.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

/**
 * Must run synchronously inside the user-gesture event (menu click, toast click message):
 * Chrome refuses sidePanel.open() once the gesture is gone, for example after an await.
 */
function openPanel(tab?: chrome.tabs.Tab): Promise<boolean> {
  const ok = () => true;
  const refused = () => false;
  try {
    if (tab?.id !== undefined) return chrome.sidePanel.open({ tabId: tab.id }).then(ok, refused);
    if (tab?.windowId !== undefined) return chrome.sidePanel.open({ windowId: tab.windowId }).then(ok, refused);
  } catch {
    // sidePanel.open() is missing (Chrome < 116): the badge below asks for a click on the icon.
  }
  return Promise.resolve(false);
}

/** Stores the text for the side panel. If the panel could not open, a badge asks the user to click the icon. */
async function handOff(text: string, pageUrl: string | undefined, via: PendingVia, opened: Promise<boolean>) {
  await chrome.storage.session.set({ [PENDING_KEY]: makePending(text, pageUrl, via) });
  const ok = await opened;
  if (!ok) {
    await chrome.action.setBadgeBackgroundColor({ color: '#E8C547' });
    await chrome.action.setBadgeTextColor({ color: '#121418' });
    await chrome.action.setBadgeText({ text: '1' });
  }
  return ok;
}

/** The menu's selectionText loses line breaks: read the selection itself when the page allows it (activeTab). */
async function readSelection(tab: chrome.tabs.Tab | undefined, frameId = 0): Promise<string> {
  if (tab?.id === undefined) return '';
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id, frameIds: [frameId] },
      func: () => {
        const el = document.activeElement;
        if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
          return el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0);
        }
        return String(getSelection() ?? '');
      },
    });
    return typeof res?.result === 'string' ? res.result : '';
  } catch {
    return '';
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  const opened = openPanel(tab);
  (async () => {
    const text = (await readSelection(tab, info.frameId)) || info.selectionText || '';
    if (text.trim()) await handOff(text, info.pageUrl || tab?.url, 'selection', opened);
  })().catch(() => {});
});

// "Open Airlock" on the paste toast (content script). Only messages from this extension's own
// content scripts, running in a tab, are accepted.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !sender.tab) return false;
  if (isSetBadgeMessage(message)) {
    // Per-site on/off badge, scoped to the sending tab. Carries no page content.
    const tabId = sender.tab.id;
    if (tabId !== undefined) {
      chrome.action.setBadgeBackgroundColor({ color: '#E8C547', tabId }).catch(() => {});
      chrome.action.setBadgeTextColor({ color: '#121418', tabId }).catch(() => {});
      chrome.action.setBadgeText({ text: message.text, tabId }).catch(() => {});
    }
    sendResponse({ ok: true });
    return false;
  }
  if (!isOpenWithTextMessage(message)) return false;
  const opened = openPanel(sender.tab);
  const reply = (r: OpenWithTextResponse) => sendResponse(r);
  handOff(message.text, sender.url ?? sender.tab.url, 'paste', opened)
    .then((ok) => reply({ ok: true, opened: ok }))
    .catch(() => reply({ ok: false, opened: false }));
  return true;
});
