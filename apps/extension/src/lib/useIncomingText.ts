// Receives the text sent by the context menu or the paste toast. The service worker leaves it in
// chrome.storage.session (memory only); the panel takes it once and deletes it right away.
import { useEffect, useRef } from 'react';
import { PENDING_KEY, isFreshPending, isPendingText, type PendingText } from './messages';
import { ext } from './chromeApi';

export function useIncomingText(onText: (pending: PendingText) => void): void {
  const handler = useRef(onText);
  useEffect(() => {
    handler.current = onText;
  });

  useEffect(() => {
    const api = ext;
    const session = api?.storage?.session;
    if (!api || !session) return;
    let alive = true;
    let lastAt = -1;
    const take = (value: unknown) => {
      if (!alive || !isPendingText(value) || value.at === lastAt) return;
      lastAt = value.at;
      session.remove(PENDING_KEY).catch(() => {});
      api.action.setBadgeText({ text: '' }).catch(() => {});
      if (isFreshPending(value)) handler.current(value);
    };
    session
      .get(PENDING_KEY)
      .then((items) => take(items[PENDING_KEY]))
      .catch(() => {});
    const onChanged = (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
      if (area === 'session' && changes[PENDING_KEY]?.newValue !== undefined) take(changes[PENDING_KEY].newValue);
    };
    api.storage.onChanged.addListener(onChanged);
    return () => {
      alive = false;
      api.storage.onChanged.removeListener(onChanged);
    };
  }, []);
}
