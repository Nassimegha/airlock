// Textbox helpers for the in-page intercept: reading and replacing the prompt in a
// textarea, input, or contenteditable editor (ProseMirror, Quill) in a way the site's
// own framework notices (native setter + input event, or execCommand insertText).

/** Smallest key-event surface the Enter check needs (testable with fakes). */
export interface KeyPress {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  isComposing?: boolean;
}

/** Plain Enter sends on all three chat sites; Shift+Enter is a newline, Ctrl/Meta+Enter is the site's own shortcut. */
export function isSendEnter(e: KeyPress): boolean {
  return e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.isComposing !== true;
}

export function readTextbox(el: Element): string {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) return el.value;
  if (el instanceof HTMLElement) return el.innerText ?? el.textContent ?? '';
  return el.textContent ?? '';
}

function setNativeValue(el: HTMLTextAreaElement | HTMLInputElement, text: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, text);
  else el.value = text;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function setEditableText(el: HTMLElement, text: string): void {
  el.focus();
  const selection = document.getSelection();
  if (selection) selection.selectAllChildren(el);
  let inserted = false;
  try {
    inserted = document.execCommand('insertText', false, text);
  } catch {
    inserted = false;
  }
  if (!inserted) {
    el.textContent = text;
    el.dispatchEvent(new InputEvent('input', { bubbles: true }));
  }
}

export function writeTextbox(el: Element, text: string): void {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    setNativeValue(el, text);
    return;
  }
  if (el instanceof HTMLElement) {
    setEditableText(el, text);
    return;
  }
  el.textContent = text;
}
