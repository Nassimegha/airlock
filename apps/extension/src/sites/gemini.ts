// Gemini adapter (gemini.google.com). The prompt box is a Quill editor inside
// <rich-textarea>; the send button is labelled "Send message". Generic fallbacks
// cover redesigns. Selector status: best effort from the public DOM, real-site run
// still unverified.
import type { SiteAdapter } from './types';

export const geminiAdapter: SiteAdapter = {
  id: 'gemini',
  label: 'Gemini',
  hosts: ['gemini.google.com'],
  textbox: [
    'rich-textarea div.ql-editor[contenteditable="true"]',
    'div.ql-editor[contenteditable="true"]',
    '[aria-label="Enter a prompt here"]',
    'rich-textarea [contenteditable="true"]',
    'form [contenteditable="true"]',
    'textarea',
  ],
  send: [
    'button[aria-label="Send message"]',
    '[data-testid="send-button"]',
    'button.send-button',
    'form button[type="submit"]',
  ],
  replies: ['message-content', '.model-response-text', '.response-content'],
  composer: ['rich-textarea', 'form'],
};
