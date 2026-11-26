// Per-site on/off toggle, stored in chrome.storage.local (survives reloads, never leaves
// the browser). Every site defaults to ON: only an explicit false disables Airlock there.
import type { SiteId } from '../sites/types';

export const SITE_TOGGLE_PREFIX = 'airlock.siteEnabled.';

export function toggleKey(siteId: SiteId): string {
  return `${SITE_TOGGLE_PREFIX}${siteId}`;
}

/** Only an explicit false-like value disables a site; missing or malformed values stay on. */
export function parseStoredEnabled(value: unknown): boolean {
  if (value === false || value === 0 || value === 'false' || value === '0' || value === 'off') return false;
  return true;
}

/** Smallest storage surface the toggle needs (the real one wraps chrome.storage.local). */
export interface ToggleStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

/** Undefined outside the extension (dev preview, headless checks without the stub). */
export function chromeToggleStore(): ToggleStore | undefined {
  try {
    const storage = globalThis.chrome?.storage?.local;
    if (!storage) return undefined;
    return {
      get: (key) => storage.get(key).then((all) => (all as Record<string, unknown>)[key]),
      set: (key, value) => storage.set({ [key]: value }).then(() => undefined),
    };
  } catch {
    return undefined;
  }
}

export async function isSiteEnabled(siteId: SiteId, store?: ToggleStore | undefined): Promise<boolean> {
  if (!store) return true;
  try {
    return parseStoredEnabled(await store.get(toggleKey(siteId)));
  } catch {
    return true;
  }
}

export async function setSiteEnabled(siteId: SiteId, enabled: boolean, store?: ToggleStore | undefined): Promise<void> {
  if (!store) return;
  await store.set(toggleKey(siteId), enabled);
}

/** Calls back with the new state whenever this site's toggle changes. Returns an unsubscribe. */
export function watchSiteEnabled(siteId: SiteId, cb: (enabled: boolean) => void): () => void {
  try {
    const onChanged = globalThis.chrome?.storage?.onChanged;
    if (!onChanged) return () => {};
    const key = toggleKey(siteId);
    const listener = (changes: Record<string, { newValue?: unknown }>) => {
      if (key in changes) cb(parseStoredEnabled(changes[key].newValue));
    };
    onChanged.addListener(listener);
    return () => onChanged.removeListener(listener);
  } catch {
    return () => {};
  }
}
