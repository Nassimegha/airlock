import { describe, expect, it } from 'vitest';
import { leakCheck, TokenVault } from '@airlock/core';
import { sealPrompt } from '../src/lib/sealer';

describe('sealPrompt', () => {
  it('seals email and phone into tokens with no raw value left', async () => {
    const result = await sealPrompt({ text: 'Call me at +1 415-555-0132 or ada@example.com about the invoice.' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.sealedText).toContain('[PHONE_1]');
    expect(result.sealedText).toContain('[EMAIL_1]');
    expect(result.sealedText).not.toContain('415-555-0132');
    expect(result.sealedText).not.toContain('ada@example.com');
    expect(result.entityCount).toBe(2);
    expect(result.protectionLevel).toBe('basic');
    expect(leakCheck(result.sealedText, result.vault).ok).toBe(true);
  });

  it('leaves clean text untouched and reports zero entities', async () => {
    const result = await sealPrompt({ text: 'Explain how photosynthesis works.' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entityCount).toBe(0);
    expect(result.sealedText).toBe('Explain how photosynthesis works.');
  });

  it('passes blank text through without sealing', async () => {
    const result = await sealPrompt({ text: '   ' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entityCount).toBe(0);
    expect(result.sealedText).toBe('   ');
  });

  it('keeps tokens stable when the page vault is reused across seals', async () => {
    const vault = new TokenVault();
    const first = await sealPrompt({ text: 'Write to ada@example.com today.', vault });
    const second = await sealPrompt({ text: 'Also remind ada@example.com tomorrow.', vault });
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.sealedText).toContain('[EMAIL_1]');
    expect(second.sealedText).toContain('[EMAIL_1]');
    expect(second.sealedText).not.toContain('ada@example.com');
  });

  it('seals team custom terms too', async () => {
    const result = await sealPrompt({ text: 'Status update for Project Falcon.', customTerms: ['Project Falcon'] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.sealedText).not.toContain('Project Falcon');
  });
});
