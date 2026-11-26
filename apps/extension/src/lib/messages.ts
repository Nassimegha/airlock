// Messages and storage keys shared by the content script, the service worker and the side panel.
// Raw text only travels inside the browser: runtime messaging, then chrome.storage.session, which
// is kept in memory (never written to disk) and is not readable by content scripts by default.

/** Context-menu item shown on selected text. */
export const MENU_ID = 'airlock-protect-selection';

/** chrome.storage.session key holding the text waiting for the side panel. */
export const PENDING_KEY = 'airlock.pending';

/** Content script -> service worker, sent when the user clicks "Open Airlock" on the paste toast. */
export const OPEN_WITH_TEXT = 'airlock/open-with-text';

/** Longest text handed to the side panel. Longer texts are cut at a line or word boundary. */
export const MAX_TRANSFER_CHARS = 200_000;

/** A pending text older than this is dropped instead of being loaded into the side panel. */
export const PENDING_TTL_MS = 15 * 60_000;

export type PendingVia = 'paste' | 'selection';

export interface OpenWithTextMessage {
  type: typeof OPEN_WITH_TEXT;
  text: string;
}

export interface OpenWithTextResponse {
  ok: boolean;
  /** False when Chrome refused to open the side panel: the text waits until the user clicks the toolbar icon. */
  opened: boolean;
}

export interface PendingText {
  text: string;
  /** Host name of the page the text came from, e.g. "chatgpt.com". Never the full URL. */
  source: string;
  via: PendingVia;
  at: number;
  truncated: boolean;
}

export function isOpenWithTextMessage(m: unknown): m is OpenWithTextMessage {
  if (!m || typeof m !== 'object') return false;
  const o = m as Record<string, unknown>;
  return o.type === OPEN_WITH_TEXT && typeof o.text === 'string' && o.text.trim().length > 0;
}

export function isPendingText(v: unknown): v is PendingText {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.text === 'string' &&
    typeof o.source === 'string' &&
    (o.via === 'paste' || o.via === 'selection') &&
    typeof o.at === 'number' &&
    typeof o.truncated === 'boolean'
  );
}

export function isFreshPending(p: PendingText, now = Date.now()): boolean {
  return now - p.at <= PENDING_TTL_MS;
}

/** Host name only: paths and query strings can themselves contain IDs. */
export function hostOf(url?: string): string {
  if (!url) return '';
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

/**
 * Cuts a long text before `max`, preferring a line break (values never span lines), then the end
 * of a sentence, then a space, so an ID or a phone number is not split in two.
 */
export function cutText(text: string, max = MAX_TRANSFER_CHARS): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false };
  const head = text.slice(0, max);
  const floor = Math.floor(max / 2);
  let cut = head.lastIndexOf('\n');
  if (cut < floor) cut = lastIndexWhere(head, floor, (i) => /[.!?]/.test(head[i]) && /\s/.test(head[i + 1] ?? '')) + 1;
  if (cut < floor) cut = lastIndexWhere(head, floor, (i) => /\s/.test(head[i]));
  return { text: cut >= floor ? head.slice(0, cut) : head, truncated: true };
}

function lastIndexWhere(s: string, floor: number, test: (i: number) => boolean): number {
  for (let i = s.length - 1; i >= floor; i--) if (test(i)) return i;
  return -1;
}

export function makePending(text: string, pageUrl: string | undefined, via: PendingVia, now = Date.now()): PendingText {
  const cut = cutText(text);
  return { text: cut.text, source: hostOf(pageUrl), via, at: now, truncated: cut.truncated };
}

/** Content script -> service worker: mirrors the per-site on/off state on the toolbar badge. */
export const SET_BADGE = 'airlock/set-badge';

export interface SetBadgeMessage {
  type: typeof SET_BADGE;
  /** '' when protection is on (no badge), 'off' when the user disabled this site. */
  text: string;
}

export function isSetBadgeMessage(m: unknown): m is SetBadgeMessage {
  if (!m || typeof m !== 'object') return false;
  const o = m as Record<string, unknown>;
  return o.type === SET_BADGE && (o.text === '' || o.text === 'off');
}
