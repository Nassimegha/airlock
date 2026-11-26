// chrome.* extension APIs exist only when the side panel runs inside the extension. In a normal tab
// (dev preview, Playwright checks) `ext` is undefined, so every caller skips them and the page still renders.
export const ext: typeof chrome | undefined =
  typeof chrome !== 'undefined' && typeof chrome.runtime?.id === 'string' ? chrome : undefined;
