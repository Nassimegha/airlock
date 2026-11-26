// "Copy sealed text" fallback: when no textbox selector matches (the site redesigned
// its DOM), the user still gets a working path. A small floating button opens a panel
// with its own input: the text is sealed locally (same sealer as the intercept) and the
// sealed text can be copied into the chat. Raw text stays inside the closed Shadow DOM.
import { adoptStyles, attachClosedHost, el } from './shadow';
import { copyText } from './clipboard';
import type { SealResult } from './sealer';

const CSS = `
.entry {
  position: fixed; left: 16px; bottom: 16px; z-index: 2147483646;
  height: 36px; padding: 0 14px; border-radius: 999px;
  border: 1px solid #16181d; background: #16181d; color: #fbf9f5; color-scheme: light;
  font: 600 13px/1 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  box-shadow: 0 1px 2px rgba(22, 24, 29, 0.06), 0 8px 24px rgba(22, 24, 29, 0.12); cursor: pointer; pointer-events: auto;
  max-width: calc(100vw - 32px); white-space: nowrap;
}
.entry:hover { background: #2a2e36; }
.panel {
  position: fixed; left: 16px; bottom: 16px; z-index: 2147483646;
  box-sizing: border-box; width: 344px; max-width: calc(100vw - 32px);
  padding: 14px; border: 1px solid rgba(22, 24, 29, 0.1); border-radius: 14px;
  background: #fbf9f5; color: #16181d; color-scheme: light;
  box-shadow: 0 1px 2px rgba(22, 24, 29, 0.06), 0 16px 40px rgba(22, 24, 29, 0.12);
  font: 13px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  pointer-events: auto;
}
.title { font-weight: 600; font-size: 13px; }
.sub { margin: 4px 0 10px; color: #8a8f98; font-size: 12px; }
.field { display: block; margin: 0 0 8px; font-size: 12px; font-weight: 600; color: #4a4f59; }
.area {
  box-sizing: border-box; width: 100%; min-height: 64px; resize: vertical;
  padding: 8px 10px; margin: 0 0 10px; border: 1px solid rgba(22, 24, 29, 0.15); border-radius: 10px;
  background: #ffffff; color: #16181d; font: inherit; font-size: 12.5px;
}
.area:focus { outline: none; border-color: #0e9f6e; }
.area[readonly] { font-family: ui-monospace, "JetBrains Mono", monospace; }
.row { display: flex; gap: 8px; margin-bottom: 8px; }
button.action {
  all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center;
  height: 32px; padding: 0 14px; border-radius: 10px; cursor: pointer;
  font: inherit; font-size: 12.5px; font-weight: 600;
}
button.primary { background: #16181d; color: #fbf9f5; }
button.primary:hover { background: #2a2e36; }
button.primary:disabled { opacity: 0.6; cursor: default; }
button.ghost { border: 1px solid rgba(22, 24, 29, 0.15); color: #4a4f59; background: #fbf9f5; }
button.ghost:hover { border-color: rgba(22, 24, 29, 0.3); background: #f5f2ec; }
.status { min-height: 18px; margin: 0; font-size: 12px; color: #8a8f98; }
.entry:focus-visible, button.action:focus-visible, .area:focus-visible { outline: 2px solid #0e9f6e; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
  .entry, .panel, button.action { transition: none; }
}
`;

export interface FallbackOptions {
  siteLabel: string;
  seal: (text: string) => Promise<SealResult>;
}

export interface FallbackHandle {
  close: () => void;
}

/** Status line for a finished seal. Pure helper so the copy is unit-tested. */
export function sealStatus(result: SealResult): string {
  if (!result.ok) return result.reason;
  if (result.entityCount === 0) return 'No sensitive items found. The text is unchanged and safe to copy.';
  return (
    `${result.entityCount} sensitive item${result.entityCount === 1 ? '' : 's'} sealed on this device` +
    (result.protectionLevel === 'full' ? ' (Full protection).' : ' (Basic protection).') +
    ' Copy it into the chat.'
  );
}

export function showSealFallback(opts: FallbackOptions): FallbackHandle {
  const { host, root } = attachClosedHost(
    'airlock-fallback',
    'all:initial !important;position:fixed !important;inset:0 !important;display:block !important;z-index:2147483646 !important;pointer-events:none !important;'
  );
  adoptStyles(root, CSS);

  const entry = el('button', 'entry', 'Seal text with Airlock');
  entry.type = 'button';
  entry.setAttribute('aria-label', `Airlock could not find the ${opts.siteLabel} message box. Activate to seal text manually.`);
  root.append(entry);

  const panel = el('div', 'panel');
  panel.style.display = 'none';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Seal text with Airlock');
  const title = el('p', 'title', `Airlock could not find the ${opts.siteLabel} message box`);
  const sub = el(
    'p',
    'sub',
    'The site may have changed its layout. Paste your message below: it is sealed on this device, then copy the sealed text into the chat.'
  );
  const inputLabel = el('label', 'field', 'Your message (stays on this device)');
  const input = el('textarea', 'area');
  input.setAttribute('aria-label', 'Your message. It stays on this device.');
  input.rows = 3;
  const sealButton = el('button', 'action primary', 'Seal text');
  sealButton.type = 'button';
  const outputLabel = el('label', 'field', 'Sealed text (safe to send)');
  const output = el('textarea', 'area');
  output.setAttribute('aria-label', 'Sealed text. Safe to send.');
  output.readOnly = true;
  output.rows = 3;
  const copyButton = el('button', 'action ghost', 'Copy sealed text');
  copyButton.type = 'button';
  copyButton.disabled = true;
  const closeButton = el('button', 'action ghost', 'Close');
  closeButton.type = 'button';
  const status = el('p', 'status');
  status.setAttribute('role', 'status');
  const row = el('div', 'row');
  row.append(sealButton, copyButton, closeButton);
  panel.append(title, sub, inputLabel, input, outputLabel, output, row, status);
  root.append(panel);

  entry.addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    entry.style.display = 'none';
    panel.style.display = '';
    input.focus();
  });

  sealButton.addEventListener('click', (e) => {
    if (!e.isTrusted || sealButton.disabled) return;
    const text = input.value;
    if (!text.trim()) {
      status.textContent = 'Type or paste a message first.';
      return;
    }
    sealButton.disabled = true;
    status.textContent = 'Sealing on this device…';
    opts
      .seal(text)
      .then((result) => {
        if (result.ok) {
          output.value = result.sealedText;
          copyButton.disabled = false;
        } else {
          output.value = '';
          copyButton.disabled = true;
        }
        status.textContent = sealStatus(result);
      })
      .catch(() => {
        output.value = '';
        copyButton.disabled = true;
        status.textContent = 'Airlock could not seal this text. Please try again.';
      })
      .finally(() => {
        sealButton.disabled = false;
      });
  });

  copyButton.addEventListener('click', (e) => {
    if (!e.isTrusted || copyButton.disabled) return;
    copyText(output.value).then((ok) => {
      status.textContent = ok ? 'Copied. Paste it into the chat.' : 'Copy failed. Select the sealed text and copy it manually.';
    });
  });

  const handle: FallbackHandle = {
    close: () => host.remove(),
  };
  closeButton.addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    handle.close();
  });

  return handle;
}
