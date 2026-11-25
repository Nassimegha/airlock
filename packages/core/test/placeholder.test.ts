import { describe, it, expect } from 'vitest';
import { regexMask } from '../src/regexMask';

describe('@airlock/core placeholder', () => {
  it('exports stub regexMask without error', () => {
    const result = regexMask('Hello world');
    expect(result.originalText).toBe('Hello world');
    expect(result.maskedText).toBe('Hello world');
  });
});
