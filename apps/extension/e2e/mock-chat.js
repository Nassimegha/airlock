// Fake site backend for the mock chat harness (runs as the page's own script, like the
// real chat site's code). It records every sent payload in window.__sent, renders the
// user bubble, then streams an assistant reply that echoes the sealed tokens back. The
// reply grows through appendData on one text node, like incremental streaming
// (characterData mutations the reply watcher must handle chunk by chunk).
(function () {
  'use strict';

  window.__sent = [];
  window.__streamDone = false;

  if (new URLSearchParams(window.location.search).has('nobox')) {
    document.getElementById('composer-form')?.remove();
  }

  const form = document.getElementById('composer-form');
  const editor = document.getElementById('prompt-textarea');
  const conversation = document.getElementById('conversation');
  const sentItems = document.getElementById('sent-items');

  function bubble(role, text) {
    const div = document.createElement('div');
    div.className = 'bubble';
    div.setAttribute('data-message-author-role', role);
    div.textContent = text;
    conversation.append(div);
    return div;
  }

  function logSent(text) {
    window.__sent.push(text);
    const li = document.createElement('li');
    const code = document.createElement('code');
    code.textContent = text;
    li.append(code);
    sentItems.append(li);
  }

  /** Builds a reply that echoes the sealed tokens, split into small streaming chunks. */
  function replyChunks(sentText) {
    const tokens = sentText.match(/\[[A-Z]+(?:_[A-Z]+)*_\d+\]/g) || [];
    const who = tokens[0] || 'them';
    const how = tokens[1] || 'that channel';
    const about = tokens[2] || 'that matter';
    const full = `Noted. I will contact ${who} at ${how} about ${about} tomorrow.`;
    const chunks = [];
    // Split mid-token on purpose for one chunk, so partial tokens must not break rehydration.
    const words = full.split(' ');
    let carry = '';
    for (const word of words) {
      const piece = (carry ? carry + ' ' : '') + word;
      if (piece.length > 18) {
        chunks.push(piece + ' ');
        carry = '';
      } else {
        carry = piece;
      }
    }
    if (carry) chunks.push(carry);
    // Force a mid-token split: cut the first token-like chunk in two uneven parts.
    for (let i = 0; i < chunks.length; i++) {
      const at = chunks[i].indexOf('[');
      if (at !== -1 && chunks[i].length - at > 6) {
        const cut = at + 3;
        chunks.splice(i, 1, chunks[i].slice(0, cut), chunks[i].slice(cut));
        break;
      }
    }
    return chunks;
  }

  function streamReply(sentText) {
    window.__streamDone = false;
    const div = document.createElement('div');
    div.className = 'bubble';
    div.setAttribute('data-message-author-role', 'assistant');
    const body = document.createElement('div');
    body.className = 'markdown';
    const node = document.createTextNode('');
    body.append(node);
    div.append(body);
    conversation.append(div);
    const chunks = replyChunks(sentText);
    let i = 0;
    const tick = () => {
      if (i < chunks.length) {
        node.appendData(chunks[i]);
        i += 1;
        window.setTimeout(tick, 120);
      } else {
        window.__streamDone = true;
      }
    };
    window.setTimeout(tick, 150);
  }

  function submit() {
    const text = (editor.innerText || '').replace(/\n+$/, '');
    if (!text.trim()) return;
    logSent(text);
    bubble('user', text);
    editor.textContent = '';
    editor.focus();
    streamReply(text);
  }

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    submit();
  });

  editor?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      form?.requestSubmit();
    }
  });
})();
