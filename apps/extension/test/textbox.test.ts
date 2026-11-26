import { describe, expect, it } from 'vitest';
import { isSendEnter, type KeyPress } from '../src/lib/textbox';

const key = (over: Partial<KeyPress> = {}): KeyPress => ({
  key: 'Enter',
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...over,
});

describe('isSendEnter', () => {
  it('accepts a plain Enter', () => {
    expect(isSendEnter(key())).toBe(true);
  });

  it('rejects newlines, shortcuts, and other keys', () => {
    expect(isSendEnter(key({ shiftKey: true }))).toBe(false);
    expect(isSendEnter(key({ ctrlKey: true }))).toBe(false);
    expect(isSendEnter(key({ metaKey: true }))).toBe(false);
    expect(isSendEnter(key({ altKey: true }))).toBe(false);
    expect(isSendEnter(key({ isComposing: true }))).toBe(false);
    expect(isSendEnter(key({ key: 'a' }))).toBe(false);
    expect(isSendEnter(key({ key: 'Shift' }))).toBe(false);
  });
});
