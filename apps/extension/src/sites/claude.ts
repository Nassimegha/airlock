// Claude adapter (claude.ai). The prompt box is a contenteditable div inside a fieldset;
// the send button is the fieldset submit. Generic fallbacks cover redesigns.
// Selector status: best effort from the public DOM, real-site run still unverified.
import type { SiteAdapter } from './types';

export const claudeAdapter: SiteAdapter = {
  id: 'claude',
  label: 'Claude',
  hosts: ['claude.ai'],
  textbox: [
    'fieldset div[contenteditable="true"]',
    'div[contenteditable="true"][data-testid="chat-input"]',
    'form div[contenteditable="true"]',
    'fieldset textarea',
    'div[contenteditable="true"]',
    'textarea',
  ],
  send: [
    'button[aria-label="Send message"]',
    'fieldset button[type="submit"]',
    'form button[type="submit"]',
    'button[type="submit"]',
  ],
  replies: ['.font-claude-message', '[data-message-author-role="assistant"]', 'main article'],
  composer: ['fieldset', 'form'],
};
