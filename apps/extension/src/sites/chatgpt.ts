// ChatGPT adapter (chatgpt.com). The prompt box is a ProseMirror contenteditable div;
// the send button carries a test id. Generic form fallbacks cover redesigns.
// Selector status: best effort from the public DOM, real-site run still unverified.
import type { SiteAdapter } from './types';

export const chatgptAdapter: SiteAdapter = {
  id: 'chatgpt',
  label: 'ChatGPT',
  hosts: ['chatgpt.com', 'chat.openai.com'],
  textbox: [
    '#prompt-textarea',
    'div#prompt-textarea[contenteditable="true"]',
    '[data-testid="prompt-textarea"]',
    'form div[contenteditable="true"]',
    'main form [contenteditable="true"]',
    'form textarea',
  ],
  send: [
    'button[data-testid="send-button"]',
    'form button[aria-label="Send prompt"]',
    'button[aria-label="Send prompt"]',
    'form button[type="submit"]',
  ],
  replies: ['[data-message-author-role="assistant"]', '.markdown'],
  composer: ['form', 'main form'],
};
