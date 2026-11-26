import { describe, expect, it } from 'vitest';
import {
  isSiteEnabled,
  parseStoredEnabled,
  setSiteEnabled,
  toggleKey,
  type ToggleStore,
} from '../src/lib/siteToggle';

const memoryStore = (initial: Record<string, unknown> = {}): ToggleStore => {
  const map = new Map(Object.entries(initial));
  return {
    get: (key) => Promise.resolve(map.get(key)),
    set: (key, value) => {
      map.set(key, value);
      return Promise.resolve();
    },
  };
};

describe('toggleKey', () => {
  it('namespaces keys per site', () => {
    expect(toggleKey('chatgpt')).toBe('airlock.siteEnabled.chatgpt');
    expect(toggleKey('claude')).not.toBe(toggleKey('gemini'));
  });
});

describe('parseStoredEnabled', () => {
  it('defaults to on for missing or malformed values', () => {
    expect(parseStoredEnabled(undefined)).toBe(true);
    expect(parseStoredEnabled(null)).toBe(true);
    expect(parseStoredEnabled(true)).toBe(true);
    expect(parseStoredEnabled('yes')).toBe(true);
    expect(parseStoredEnabled(42)).toBe(true);
  });

  it('turns off only on explicit false-like values', () => {
    expect(parseStoredEnabled(false)).toBe(false);
    expect(parseStoredEnabled(0)).toBe(false);
    expect(parseStoredEnabled('false')).toBe(false);
    expect(parseStoredEnabled('off')).toBe(false);
  });
});

describe('isSiteEnabled / setSiteEnabled', () => {
  it('is on by default and round-trips the toggle', async () => {
    const store = memoryStore();
    expect(await isSiteEnabled('chatgpt', store)).toBe(true);
    await setSiteEnabled('chatgpt', false, store);
    expect(await isSiteEnabled('chatgpt', store)).toBe(false);
    expect(await isSiteEnabled('gemini', store)).toBe(true);
    await setSiteEnabled('chatgpt', true, store);
    expect(await isSiteEnabled('chatgpt', store)).toBe(true);
  });

  it('stays on without a store or when the store throws', async () => {
    expect(await isSiteEnabled('chatgpt', undefined)).toBe(true);
    const broken: ToggleStore = {
      get: () => Promise.reject(new Error('denied')),
      set: () => Promise.reject(new Error('denied')),
    };
    expect(await isSiteEnabled('chatgpt', broken)).toBe(true);
    await expect(setSiteEnabled('chatgpt', false, undefined)).resolves.toBeUndefined();
  });
});
