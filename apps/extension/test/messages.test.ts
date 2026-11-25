import { describe, expect, it } from 'vitest';
import {
  MAX_TRANSFER_CHARS,
  OPEN_WITH_TEXT,
  PENDING_TTL_MS,
  cutText,
  hostOf,
  isFreshPending,
  isOpenWithTextMessage,
  isPendingText,
  makePending,
} from '../src/lib/messages';

describe('isOpenWithTextMessage', () => {
  it('accepts only the toast message with non-empty text', () => {
    expect(isOpenWithTextMessage({ type: OPEN_WITH_TEXT, text: 'CIN BE 784512' })).toBe(true);
    expect(isOpenWithTextMessage({ type: OPEN_WITH_TEXT, text: '   ' })).toBe(false);
    expect(isOpenWithTextMessage({ type: OPEN_WITH_TEXT, text: 42 })).toBe(false);
    expect(isOpenWithTextMessage({ type: 'other', text: 'x' })).toBe(false);
    expect(isOpenWithTextMessage(null)).toBe(false);
    expect(isOpenWithTextMessage('airlock/open-with-text')).toBe(false);
  });
});

describe('hostOf', () => {
  it('keeps the host name only (paths and queries can hold IDs)', () => {
    expect(hostOf('https://chatgpt.com/c/68a1-case-2026-0418?patient=123-45-6789')).toBe('chatgpt.com');
    expect(hostOf('https://gemini.google.com/app')).toBe('gemini.google.com');
    expect(hostOf('not a url')).toBe('');
    expect(hostOf(undefined)).toBe('');
  });
});

describe('cutText', () => {
  it('leaves normal texts untouched', () => {
    expect(cutText('Call +44 20 7946 0958.', 100)).toEqual({ text: 'Call +44 20 7946 0958.', truncated: false });
  });

  it('prefers the last line break so a value is never split', () => {
    const text = `${'a'.repeat(70)}\nIBAN DE89 3704 0044 0532 0130 00 and more`;
    expect(cutText(text, 100)).toEqual({ text: 'a'.repeat(70), truncated: true });
  });

  it('falls back to the end of a sentence, then to a space', () => {
    const sentence = `${'b'.repeat(60)}. Phone +212 661 23 45 67 again and again`;
    expect(cutText(sentence, 90).text).toBe(`${'b'.repeat(60)}.`);
    const spaces = `${'c'.repeat(80)} +212661234567 tail`;
    expect(cutText(spaces, 90).text).toBe('c'.repeat(80));
  });

  it('cuts hard when there is no break at all', () => {
    expect(cutText('x'.repeat(150), 100)).toEqual({ text: 'x'.repeat(100), truncated: true });
  });
});

describe('makePending / isPendingText / isFreshPending', () => {
  it('builds a valid pending text with the source host only', () => {
    const p = makePending('Salma Tazi, 06 12 34 56 78', 'https://claude.ai/chat/abc?x=1', 'paste', 1000);
    expect(p).toEqual({ text: 'Salma Tazi, 06 12 34 56 78', source: 'claude.ai', via: 'paste', at: 1000, truncated: false });
    expect(isPendingText(p)).toBe(true);
  });

  it('flags texts that were cut', () => {
    const p = makePending('word '.repeat(MAX_TRANSFER_CHARS), 'https://example.com', 'selection');
    expect(p.truncated).toBe(true);
    expect(p.text.length).toBeLessThanOrEqual(MAX_TRANSFER_CHARS);
  });

  it('rejects malformed values', () => {
    expect(isPendingText({ text: 'x', source: 'a', via: 'drop', at: 1, truncated: false })).toBe(false);
    expect(isPendingText({ text: 'x', source: 'a', via: 'paste', at: '1', truncated: false })).toBe(false);
    expect(isPendingText(undefined)).toBe(false);
  });

  it('drops stale texts', () => {
    const p = makePending('x', '', 'paste', 0);
    expect(isFreshPending(p, PENDING_TTL_MS)).toBe(true);
    expect(isFreshPending(p, PENDING_TTL_MS + 1)).toBe(false);
  });
});
