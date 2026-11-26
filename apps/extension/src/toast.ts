// Paste warning toast for the chat sites, drawn in a closed Shadow DOM: the page's CSS cannot restyle it
// and page scripts cannot read or click it. It is built with createElement only (no innerHTML), never takes
// focus, and hides itself after a few seconds (paused while hovered or focused).

export interface ToastContent {
  /** e.g. "3 sensitive items" */
  items: string;
  /** e.g. "ID, phone, email…" */
  kinds: string;
}

export interface ToastHandle {
  /** Replaces the message with a short follow-up and hides after `ms`. `keepDismiss` keeps a Dismiss button. */
  settle(message: string, ms: number, keepDismiss?: boolean): void;
  close(): void;
}

const AUTO_HIDE_MS = 8000;

const HOST_STYLE =
  'all:initial !important;position:fixed !important;inset:0 !important;display:block !important;' +
  'z-index:2147483647 !important;pointer-events:none !important;';

const CSS = `
.card {
  position: absolute; top: 72px; right: 20px; box-sizing: border-box;
  width: 344px; max-width: calc(100vw - 32px); padding: 12px 14px 14px; overflow: hidden;
  border: 1px solid rgba(22, 24, 29, 0.1); border-radius: 14px; background: #fbf9f5; color: #16181d; color-scheme: light;
  box-shadow: 0 1px 2px rgba(22, 24, 29, 0.06), 0 16px 40px rgba(22, 24, 29, 0.12);
  font: 13px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  -webkit-font-smoothing: antialiased; pointer-events: auto;
  animation: airlock-in 180ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.head { display: flex; align-items: center; gap: 8px; }
.logo { width: 18px; height: 18px; flex: none; }
.brand { font-weight: 600; font-size: 12.5px; letter-spacing: -0.01em; }
.tag { margin-left: auto; font-size: 11px; color: #8a8f98; }
.msg { margin: 8px 0 12px; color: #4a4f59; }
.msg strong { color: #b25e09; font-weight: 600; }
.actions { display: flex; gap: 8px; }
button {
  all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center;
  height: 30px; padding: 0 12px; border-radius: 10px; cursor: pointer;
  font: inherit; font-size: 12.5px; font-weight: 600; transition: background-color 0.15s, border-color 0.15s;
}
button:focus-visible { outline: 2px solid #0e9f6e; outline-offset: 2px; }
.primary { background: #16181d; color: #fbf9f5; }
.primary:hover { background: #2a2e36; }
.primary:disabled { opacity: 0.6; cursor: default; }
.ghost { border: 1px solid rgba(22, 24, 29, 0.15); color: #4a4f59; background: #fbf9f5; }
.ghost:hover { border-color: rgba(22, 24, 29, 0.3); background: #f5f2ec; }
.bar {
  position: absolute; left: 0; bottom: 0; width: 100%; height: 2px; background: #0e9f6e; opacity: 0.7;
  transform-origin: left; animation: airlock-shrink var(--airlock-ms, 8000ms) linear forwards;
}
.card.paused .bar { animation-play-state: paused; }
.card.leaving { opacity: 0; transform: translateY(-6px); transition: opacity 0.14s, transform 0.14s; }
@keyframes airlock-in { from { opacity: 0; transform: translateY(-8px); } }
@keyframes airlock-shrink { from { transform: scaleX(1); } to { transform: scaleX(0); } }
@media (prefers-reduced-motion: reduce) {
  .card, .card.leaving { animation: none; transition: none; }
  .bar { display: none; }
}
`;

let current: ToastHandle | null = null;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** The Airlock mark (same shapes as the favicon). */
function logo(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('class', 'logo');
  svg.setAttribute('aria-hidden', 'true');
  const shapes: [number, number, number, number, number, string][] = [
    [0, 0, 32, 32, 8, '#16181D'],
    [7, 9, 7, 14, 2, '#0E9F6E'],
    [18, 9, 7, 14, 2, '#2F6FEB'],
    [14.5, 14.5, 3, 3, 1, '#D98A0B'],
  ];
  for (const [x, y, width, height, rx, fill] of shapes) {
    const rect = document.createElementNS(ns, 'rect');
    for (const [k, v] of Object.entries({ x, y, width, height, rx, fill })) rect.setAttribute(k, String(v));
    svg.append(rect);
  }
  return svg;
}

/** Constructable stylesheets are not blocked by a page's style-src CSP; <style> is the fallback. */
function adoptStyles(root: ShadowRoot): void {
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];
  } catch {
    const style = el('style');
    style.textContent = CSS;
    root.append(style);
  }
}

export function showToast(content: ToastContent, onOpen: (toast: ToastHandle) => void): ToastHandle {
  current?.close();

  const host = document.createElement('airlock-toast');
  host.style.cssText = HOST_STYLE;
  const root = host.attachShadow({ mode: 'closed' });
  adoptStyles(root);

  const card = el('div', 'card');
  card.setAttribute('role', 'status');
  card.setAttribute('aria-live', 'polite');
  const head = el('div', 'head');
  head.append(logo(), el('span', 'brand', 'Airlock'), el('span', 'tag', 'Checked on this device'));
  const msg = el('p', 'msg');
  msg.append('This looks like it contains ', el('strong', '', content.items), ` (${content.kinds}). Protect it?`);
  const open = el('button', 'primary', 'Open Airlock');
  const dismiss = el('button', 'ghost', 'Dismiss');
  open.type = 'button';
  dismiss.type = 'button';
  const actions = el('div', 'actions');
  actions.append(open, dismiss);
  let bar = el('div', 'bar');
  card.append(head, msg, actions, bar);
  root.append(card);
  (document.body ?? document.documentElement).append(host);

  let timer = 0;
  let deadline = 0;
  let pausedLeft: number | null = null;
  let hovered = false;
  let focused = false;

  const schedule = (ms: number) => {
    window.clearTimeout(timer);
    deadline = Date.now() + ms;
    timer = window.setTimeout(close, ms);
  };
  const restartBar = (ms: number) => {
    const fresh = el('div', 'bar');
    fresh.style.setProperty('--airlock-ms', `${ms}ms`);
    bar.replaceWith(fresh);
    bar = fresh;
  };
  const sync = () => {
    if (hovered || focused) {
      if (pausedLeft !== null) return;
      pausedLeft = Math.max(0, deadline - Date.now());
      window.clearTimeout(timer);
      card.classList.add('paused');
    } else if (pausedLeft !== null) {
      const left = pausedLeft;
      pausedLeft = null;
      card.classList.remove('paused');
      schedule(left);
    }
  };

  function close() {
    window.clearTimeout(timer);
    if (current === handle) current = null;
    card.classList.add('leaving');
    window.setTimeout(() => host.remove(), 150);
  }

  const handle: ToastHandle = {
    settle(message, ms, keepDismiss = false) {
      msg.textContent = message;
      if (keepDismiss) actions.replaceChildren(dismiss);
      else actions.remove();
      restartBar(ms);
      if (pausedLeft !== null) pausedLeft = ms;
      else schedule(ms);
    },
    close,
  };

  const track = (event: string, update: () => void) =>
    card.addEventListener(event, () => {
      update();
      sync();
    });
  track('pointerenter', () => (hovered = true));
  track('pointerleave', () => (hovered = false));
  track('focusin', () => (focused = true));
  track('focusout', () => (focused = false));
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
  dismiss.addEventListener('click', close);
  open.addEventListener('click', (e) => {
    if (!e.isTrusted || open.disabled) return;
    open.disabled = true;
    open.textContent = 'Opening…';
    onOpen(handle);
  });

  schedule(AUTO_HIDE_MS);
  current = handle;
  return handle;
}

/** Plain notice card (send blocked, seal failed): a message plus Dismiss, no "Open Airlock". */
export function showNotice(message: string, ms = 6000): ToastHandle {
  const handle = showToast({ items: 'notice', kinds: 'notice' }, () => {});
  handle.settle(message, ms, true);
  return handle;
}
