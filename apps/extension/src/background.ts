// Background service worker for Airlock Chrome Extension

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'airlock-protect-selection',
    title: 'Protect with Airlock',
    contexts: ['selection'],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'airlock-protect-selection' && info.selectionText) {
    // Store selected text for the side panel
    await chrome.storage.local.set({
      airlockSelectedText: info.selectionText,
      timestamp: Date.now(),
    });

    // Open side panel if tab id is present
    if (tab?.id && chrome.sidePanel) {
      await chrome.sidePanel.open({ tabId: tab.id });
    }
  }
});

chrome.action.onClicked.addListener(async (tab) => {
  if (tab.id && chrome.sidePanel) {
    await chrome.sidePanel.open({ tabId: tab.id });
  }
});
