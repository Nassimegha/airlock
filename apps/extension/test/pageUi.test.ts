import { describe, expect, it } from 'vitest';
import { isSetBadgeMessage, SET_BADGE } from '../src/lib/messages';
import { pillDismissKey, pillPosition } from '../src/lib/pill';
import { sealStatus } from '../src/lib/sealFallback';
import { TokenVault } from '@airlock/core';

describe('isSetBadgeMessage', () => {
  it('accepts only the two badge states', () => {
    expect(isSetBadgeMessage({ type: SET_BADGE, text: '' })).toBe(true);
    expect(isSetBadgeMessage({ type: SET_BADGE, text: 'off' })).toBe(true);
    expect(isSetBadgeMessage({ type: SET_BADGE, text: '1' })).toBe(false);
    expect(isSetBadgeMessage({ type: SET_BADGE })).toBe(false);
    expect(isSetBadgeMessage({ type: 'other', text: '' })).toBe(false);
    expect(isSetBadgeMessage(null)).toBe(false);
  });
});

describe('pillDismissKey', () => {
  it('namespaces dismissal per site', () => {
    expect(pillDismissKey('chatgpt')).toBe('airlock.pillDismissed.chatgpt');
  });
});

describe('pillPosition', () => {
  const viewport = { width: 400, height: 800 };
  const pill = { width: 140, height: 32 };

  it('docks below the composer with a 12px offset when it fits', () => {
    expect(pillPosition({ top: 600, right: 380, bottom: 700 }, viewport, pill)).toEqual({ left: 240, top: 712 });
  });

  it('docks above when there is no room below', () => {
    expect(pillPosition({ top: 700, right: 380, bottom: 780 }, viewport, pill)).toEqual({ left: 240, top: 656 });
  });

  it('docks top-right without an anchor (clear of the fallback panel)', () => {
    expect(pillPosition(null, viewport, pill)).toEqual({ left: 248, top: 12 });
  });
});

describe('sealStatus', () => {
  it('describes sealed, clean, and blocked outcomes without raw text', () => {
    const vault = new TokenVault();
    expect(sealStatus({ ok: true, sealedText: '', vault, entityCount: 2, protectionLevel: 'basic', remediated: 0 })).toContain(
      '2 sensitive items sealed on this device (Basic protection).'
    );
    expect(sealStatus({ ok: true, sealedText: 'hi', vault, entityCount: 0, protectionLevel: 'basic', remediated: 0 })).toContain(
      'No sensitive items found.'
    );
    const blocked = sealStatus({ ok: false, reason: 'Airlock blocked this prompt: 1 sensitive item could not be sealed.', findings: 1 });
    expect(blocked).toContain('blocked');
    expect(blocked).not.toContain('ada@example.com');
  });
});
