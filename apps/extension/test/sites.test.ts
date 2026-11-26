import { describe, expect, it } from 'vitest';
import {
  ADAPTERS,
  chatgptAdapter,
  claudeAdapter,
  findFirst,
  geminiAdapter,
  resolveSite,
  type SelectorRoot,
} from '../src/sites';

describe('resolveSite', () => {
  it('routes exact hosts to their adapter', () => {
    expect(resolveSite('chatgpt.com')?.id).toBe('chatgpt');
    expect(resolveSite('chat.openai.com')?.id).toBe('chatgpt');
    expect(resolveSite('claude.ai')?.id).toBe('claude');
    expect(resolveSite('gemini.google.com')?.id).toBe('gemini');
  });

  it('matches subdomains, case, and ports', () => {
    expect(resolveSite('www.chatgpt.com')?.id).toBe('chatgpt');
    expect(resolveSite('Claude.AI')?.id).toBe('claude');
    expect(resolveSite('gemini.google.com:443')?.id).toBe('gemini');
  });

  it('returns undefined for unknown or empty hosts', () => {
    expect(resolveSite('example.com')).toBeUndefined();
    expect(resolveSite('evilchatgpt.com')).toBeUndefined();
    expect(resolveSite('')).toBeUndefined();
  });
});

describe('findFirst', () => {
  const rootFor = (hits: Record<string, object>): SelectorRoot => ({
    querySelector: (sel: string) => {
      if (sel === '!!!invalid') throw new Error('bad selector');
      return hits[sel] ?? null;
    },
  });

  it('returns the first matching selector with its index', () => {
    const box = { tag: 'box' };
    const hit = findFirst<object>(rootFor({ b: box }), ['a', 'b', 'c']);
    expect(hit).toEqual({ node: box, selector: 'b', index: 1 });
  });

  it('returns null when nothing matches', () => {
    expect(findFirst(rootFor({}), ['a', 'b'])).toBeNull();
  });

  it('skips invalid selectors instead of throwing', () => {
    const box = { tag: 'box' };
    const hit = findFirst<object>(rootFor({ b: box }), ['!!!invalid', 'b']);
    expect(hit).toEqual({ node: box, selector: 'b', index: 1 });
  });
});

describe('adapter selector lists', () => {
  it('covers all three chat sites', () => {
    expect(ADAPTERS.map((a) => a.id).sort()).toEqual(['chatgpt', 'claude', 'gemini']);
  });

  it.each([chatgptAdapter, claudeAdapter, geminiAdapter])(
    '$id has a precise selector plus fallbacks, all non-empty and unique',
    (adapter) => {
      for (const list of [adapter.textbox, adapter.send, adapter.replies, adapter.composer]) {
        expect(list.length).toBeGreaterThanOrEqual(1);
        expect(new Set(list).size).toBe(list.length);
        for (const sel of list) expect(sel.trim().length).toBeGreaterThan(0);
      }
      // A redesign must degrade gracefully: at least two textbox chances per site.
      expect(adapter.textbox.length).toBeGreaterThanOrEqual(2);
      expect(adapter.hosts.length).toBeGreaterThanOrEqual(1);
    }
  );
});
