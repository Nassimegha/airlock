// Site adapter contract for the in-page intercept (V2 3.8.1).
//
// Each chat site gets one adapter with ordered selector lists: the first selector that
// matches wins, so resilient generic fallbacks sit at the end. If no textbox selector
// matches, the content script falls back to the "Copy sealed text" panel instead of
// guessing, so a site redesign degrades to a working fallback rather than a silent miss.

export type SiteId = 'chatgpt' | 'claude' | 'gemini';

export interface SiteAdapter {
  id: SiteId;
  /** Short name shown in the page pill and the fallback panel. Never a URL. */
  label: string;
  /** Host names this adapter handles (subdomains match too). */
  hosts: string[];
  /** The prompt box, in preference order: precise selectors first, generic last. */
  textbox: string[];
  /** The send button, in preference order. */
  send: string[];
  /** Assistant reply containers (only these are rehydrated in place). */
  replies: string[];
  /** Container around the textbox + send button, used to dock the status pill. */
  composer: string[];
}

/** Minimal query surface, so the matcher is unit-testable with fake roots (node env). */
export interface SelectorRoot {
  querySelector(selector: string): unknown;
}

export interface SelectorHit<T> {
  node: T;
  /** The selector that matched. */
  selector: string;
  /** Position in the list: 0 is the precise selector, higher means a fallback matched. */
  index: number;
}

/**
 * Returns the first selector that matches. An invalid selector for the current engine
 * is skipped (a list must never throw because one entry aged badly).
 */
export function findFirst<T>(root: SelectorRoot, selectors: readonly string[]): SelectorHit<T> | null {
  for (let index = 0; index < selectors.length; index++) {
    let node: unknown = null;
    try {
      node = root.querySelector(selectors[index]);
    } catch {
      continue;
    }
    if (node) return { node: node as T, selector: selectors[index], index };
  }
  return null;
}
