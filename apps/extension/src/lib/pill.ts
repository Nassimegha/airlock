// Small floating status pill for the chat sites: "Airlock on/off", docked outside the
// composer (12px offset, clamped into the viewport, so it never covers the send button).
// Click toggles the per-site switch; the cross dismisses the pill for this site.
import type { SiteId } from '../sites/types';
import { adoptStyles, attachClosedHost, el } from './shadow';
import type { ToggleStore } from './siteToggle';

export const PILL_DISMISS_PREFIX = 'airlock.pillDismissed.';

export function pillDismissKey(siteId: SiteId): string {
  return `${PILL_DISMISS_PREFIX}${siteId}`;
}

export async function isPillDismissed(siteId: SiteId, store?: ToggleStore | undefined): Promise<boolean> {
  if (!store) return false;
  try {
    return (await store.get(pillDismissKey(siteId))) === true;
  } catch {
    return false;
  }
}

export async function setPillDismissed(siteId: SiteId, store?: ToggleStore | undefined): Promise<void> {
  if (!store) return;
  try {
    await store.set(pillDismissKey(siteId), true);
  } catch {
    // Dismissal is a convenience; a failed write just shows the pill again next time.
  }
}

const PILL_OFFSET = 12;

const CSS = `
.pill {
  position: fixed; z-index: 2147483646; box-sizing: border-box;
  display: inline-flex; align-items: center; gap: 8px;
  height: 32px; padding: 0 8px 0 12px; border-radius: 999px;
  border: 1px solid rgba(22, 24, 29, 0.1); background: #fbf9f5; color: #16181d; color-scheme: light;
  font: 12.5px/1 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  box-shadow: 0 1px 2px rgba(22, 24, 29, 0.06), 0 8px 24px rgba(22, 24, 29, 0.12);
  cursor: pointer; white-space: nowrap;
}
.dot { width: 8px; height: 8px; border-radius: 999px; background: #0e9f6e; flex: none; }
.pill.off .dot { background: #8a8f98; }
.cross {
  all: unset; display: inline-flex; align-items: center; justify-content: center;
  width: 22px; height: 22px; border-radius: 999px; color: #8a8f98; font-size: 14px;
}
.cross:hover { background: rgba(22, 24, 29, 0.08); color: #16181d; }
.pill:focus-visible, .cross:focus-visible { outline: 2px solid #0e9f6e; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
  .pill { transition: none; }
}
`;

export interface PillOptions {
  anchor: () => Element | null;
  isEnabled: () => boolean;
  onToggle: () => void;
  onDismiss: () => void;
}

export interface PillHandle {
  close: () => void;
  refresh: () => void;
}

/**
 * Pure position math (unit-testable): below the anchor when it fits, else above. Without
 * an anchor (fallback mode) the pill docks top-right, clear of the bottom-left panel.
 */
export function pillPosition(
  anchor: { top: number; right: number; bottom: number } | null,
  viewport: { width: number; height: number },
  pill: { width: number; height: number }
): { left: number; top: number } {
  const cornerLeft = Math.max(PILL_OFFSET, viewport.width - pill.width - PILL_OFFSET);
  if (!anchor) return { left: cornerLeft, top: PILL_OFFSET };
  const leftAligned = Math.max(PILL_OFFSET, Math.min(anchor.right - pill.width, viewport.width - pill.width - PILL_OFFSET));
  const below = anchor.bottom + PILL_OFFSET;
  if (below + pill.height <= viewport.height - PILL_OFFSET) return { left: leftAligned, top: below };
  const above = anchor.top - pill.height - PILL_OFFSET;
  if (above >= PILL_OFFSET) return { left: leftAligned, top: above };
  return { left: cornerLeft, top: PILL_OFFSET };
}

export function showPill(opts: PillOptions): PillHandle {
  const { host, root } = attachClosedHost(
    'airlock-pill',
    'all:initial !important;position:fixed !important;inset:0 !important;display:block !important;z-index:2147483646 !important;pointer-events:none !important;'
  );
  adoptStyles(root, CSS);

  const pill = el('button', 'pill');
  pill.type = 'button';
  const dot = el('span', 'dot');
  dot.setAttribute('aria-hidden', 'true');
  const label = el('span', '', '');
  const cross = el('span', 'cross', '×');
  cross.setAttribute('role', 'button');
  cross.setAttribute('aria-label', 'Dismiss the Airlock pill');
  cross.setAttribute('tabindex', '0');
  pill.append(dot, label, cross);
  pill.style.pointerEvents = 'auto';
  root.append(pill);

  const paint = (): void => {
    const on = opts.isEnabled();
    pill.classList.toggle('off', !on);
    label.textContent = on ? 'Airlock on' : 'Airlock off';
    pill.setAttribute('aria-label', on ? 'Airlock is on for this site. Activate to turn it off.' : 'Airlock is off for this site. Activate to turn it on.');
  };

  let queued = false;
  const place = (): void => {
    const anchor = opts.anchor();
    const rect = anchor?.getBoundingClientRect() ?? null;
    const box = pill.getBoundingClientRect();
    // The pill reports 0x0 before its first paint; fall back to an estimate once.
    const size = box.width > 0 ? { width: box.width, height: box.height } : { width: 140, height: 32 };
    const pos = pillPosition(
      rect ? { top: rect.top, right: rect.right, bottom: rect.bottom } : null,
      { width: window.innerWidth, height: window.innerHeight },
      size
    );
    pill.style.left = `${Math.round(pos.left)}px`;
    pill.style.top = `${Math.round(pos.top)}px`;
  };
  const schedulePlace = (): void => {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(() => {
      queued = false;
      place();
    });
  };

  pill.addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    opts.onToggle();
    paint();
  });
  const dismiss = (e: Event): void => {
    e.stopPropagation();
    opts.onDismiss();
    handle.close();
  };
  cross.addEventListener('click', dismiss);
  cross.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      dismiss(e);
    }
  });

  window.addEventListener('resize', schedulePlace);
  window.addEventListener('scroll', schedulePlace, true);

  const handle: PillHandle = {
    refresh: () => {
      paint();
      place();
    },
    close: () => {
      window.removeEventListener('resize', schedulePlace);
      window.removeEventListener('scroll', schedulePlace, true);
      host.remove();
    },
  };

  paint();
  place();
  return handle;
}
