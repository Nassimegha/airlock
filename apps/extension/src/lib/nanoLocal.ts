// On-device model for the content script, through the Prompt API directly (no Firebase
// SDK in the page: it would need App Check and remote scripts, both unavailable here).
// The session is ONLY_ON_DEVICE by construction, so raw prompt text may go to it under
// the HARD RULE. Undefined when Nano is missing: sealing then uses rules only (Basic).
import type { GenerateFn } from '@airlock/core';

interface PromptSession {
  prompt(text: string): Promise<string>;
  destroy?: () => void;
}

interface LanguageModelApi {
  availability: (...args: unknown[]) => Promise<string>;
  create: (...args: unknown[]) => Promise<PromptSession>;
}

const CREATE_OPTIONS = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

function promptApi(): LanguageModelApi | undefined {
  const g = globalThis as unknown as {
    LanguageModel?: LanguageModelApi;
    ai?: { languageModel?: LanguageModelApi };
  };
  return g.LanguageModel ?? g.ai?.languageModel;
}

export async function createPageNanoGenerate(): Promise<GenerateFn | undefined> {
  try {
    const api = promptApi();
    if (!api?.availability || !api?.create) return undefined;
    let status = '';
    try {
      status = await api.availability(CREATE_OPTIONS);
    } catch {
      try {
        status = await api.availability();
      } catch {
        return undefined;
      }
    }
    if (status !== 'readily' && status !== 'available') return undefined;
    let session: PromptSession | undefined;
    return async (promptText: string) => {
      session ??= await api.create(CREATE_OPTIONS);
      return session.prompt(promptText);
    };
  } catch {
    return undefined;
  }
}
