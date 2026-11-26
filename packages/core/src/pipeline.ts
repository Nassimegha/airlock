// Airlock pipeline: Mask (on-device) -> Reason (route) -> Restore (on-device).
//
// HARD RULE enforced here: raw text only ever goes to `localGenerate` / `nanoGenerate`
// (ONLY_ON_DEVICE). `cloudGenerate` only ever receives a payload built from masked text
// that passed `leakCheck`. There is no code path that sends raw text to the cloud.
import type {
  Detection,
  EntityType,
  LocaleId,
  MaskResult,
  PrivacyReceipt,
  ProtectionLevel,
  RouteDecision,
  SealMode,
  Surface,
} from './types';
import { STRUCTURED_TYPES } from './types';
import { TokenVault } from './tokenVault';
import { detectRegex, TYPE_PRIORITY } from './regexMask';
import { nanoDetect, type GenerateFn } from './nanoMask';
import { buildMask, countByType, type MaskOptions } from './mask';
import { FakeMapper, type FakeLocale } from './seal/fakeIdentity';
import { leakCheck, TOKEN_RE, type LeakCheckOptions, type LeakCheckResult, type LeakFinding } from './leakCheck';
import { decideRoute, type RouterMode } from './router';
import { rehydrateDetailed } from './rehydrate';
import { sha256Hex } from './hash';
import { stripAccents } from './tokenVault';
import { NAME_PARTICLES } from './lexicon';

export interface AnalyzeOptions {
  customTerms?: string[];
  types?: EntityType[];
  /** Locale packs for rule detection. Undefined means every pack (safest). */
  locales?: LocaleId[];
  /** ONLY_ON_DEVICE generate function. When missing or failing, protection is Basic (rules only). */
  nanoGenerate?: GenerateFn;
  nanoTimeoutMs?: number;
  /** 'tokens' (default) seals with [TYPE_n]; 'fakes' seals with realistic stand-ins. */
  sealMode?: SealMode;
  /** Mapper that creates and remembers fake identities (fake mode only). */
  fakes?: FakeMapper;
  /** Locale applied when a fake is first created for a value. */
  fakeLocale?: FakeLocale | (string & {}) | null;
}

export interface Analysis {
  text: string;
  task: string;
  textDetections: Detection[];
  taskDetections: Detection[];
  protectionLevel: ProtectionLevel;
  nanoError?: string;
  nanoMs?: number;
  options: Pick<AnalyzeOptions, 'customTerms' | 'types' | 'locales' | 'sealMode' | 'fakes' | 'fakeLocale'>;
}

export interface MaskedView {
  vault: TokenVault;
  text: MaskResult;
  task: MaskResult;
  sealMode?: SealMode;
  /** The mapper that sealed this view (fake mode only). Needed to rehydrate answers. */
  fakes?: FakeMapper;
}

/** Step 1 — detection. Rules always run; Nano adds names, health, addresses... when available. */
export async function analyze(text: string, task: string, opts: AnalyzeOptions = {}): Promise<Analysis> {
  const ruleOpts = { customTerms: opts.customTerms, types: opts.types, locales: opts.locales };
  const textDetections = detectRegex(text, ruleOpts);
  const taskDetections = detectRegex(task, ruleOpts);
  let protectionLevel: ProtectionLevel = 'basic';
  let nanoError: string | undefined;
  let nanoMs: number | undefined;

  if (opts.nanoGenerate) {
    const t0 = Date.now();
    try {
      const [a, b] = [
        await nanoDetect(text, opts.nanoGenerate, { customTerms: opts.customTerms, timeoutMs: opts.nanoTimeoutMs }),
        task.trim().length > 12
          ? await nanoDetect(task, opts.nanoGenerate, { customTerms: opts.customTerms, timeoutMs: opts.nanoTimeoutMs })
          : [],
      ];
      textDetections.push(...a);
      taskDetections.push(...b);
      protectionLevel = 'full';
    } catch (err) {
      nanoError = err instanceof Error ? err.message : String(err);
    }
    nanoMs = Date.now() - t0;
  }

  return {
    text,
    task,
    textDetections,
    taskDetections,
    protectionLevel,
    nanoError,
    nanoMs,
    options: { ...ruleOpts, sealMode: opts.sealMode, fakes: opts.fakes, fakeLocale: opts.fakeLocale },
  };
}

const fold = (s: string) => stripAccents(s.toLowerCase().trim());

/**
 * Step 2 — masking with a vault shared by text and task. `allowValues` are values the user
 * marked as "not sensitive"; structured identifiers can never be allowed.
 * The seal mode defaults to 'tokens'; pass MaskOptions (or AnalyzeOptions at analyze time) for
 * 'fakes'. The vault always receives the originals, in both modes.
 */
export function maskAnalysis(
  analysis: Analysis,
  allowValues: string[] = [],
  vault = new TokenVault(),
  opts: MaskOptions = {}
): MaskedView {
  const sealMode: SealMode = opts.sealMode ?? analysis.options.sealMode ?? 'tokens';
  const fakes = sealMode === 'fakes' ? (opts.fakes ?? analysis.options.fakes ?? new FakeMapper()) : undefined;
  const maskOpts: MaskOptions = { sealMode, fakes, fakeLocale: opts.fakeLocale ?? analysis.options.fakeLocale };
  const allow = new Set(allowValues.map(fold));
  const keep = (d: Detection) => STRUCTURED_TYPES.includes(d.type) || !allow.has(fold(d.text));
  const text = buildMask(analysis.text, analysis.textDetections.filter(keep), vault, analysis.options.types, maskOpts);
  const task = buildMask(analysis.task, analysis.taskDetections.filter(keep), vault, analysis.options.types, maskOpts);
  return { vault, text, task, sealMode, ...(fakes ? { fakes } : {}) };
}

export function buildCloudPrompt(maskedTask: string, maskedText: string, sealMode: SealMode = 'tokens'): string {
  const intro =
    sealMode === 'fakes'
      ? 'You are a careful assistant for professional work. Personal data in the document was replaced with ' +
        'realistic but fictitious stand-ins (fake names, addresses and numbers) before it reached you.\n' +
        'Rules:\n' +
        '- Keep every name, address and number exactly as written wherever you refer to it.\n' +
        '- Never guess, invent or ask for the real values behind them; the stand-ins are not real people or accounts.\n' +
        '- Different stand-ins are different people or items.\n'
      : 'You are a careful assistant for professional work. Personal data in the document was replaced with ' +
        'placeholder tokens such as [PERSON_1], [ORG_1], [NATIONAL_ID_1] or [PHONE_1] before it reached you.\n' +
        'Rules:\n' +
        '- Keep every token exactly as written, with its square brackets, wherever you refer to that item.\n' +
        '- Never guess, invent or ask for the real values behind tokens.\n' +
        '- Different token numbers are different people or items.\n';
  return (
    intro +
    '- Answer in the language of the task.\n\n' +
    `Task: ${maskedTask || 'Summarize the document.'}\n\n` +
    `Document:\n"""\n${maskedText}\n"""`
  );
}

export function buildLocalPrompt(task: string, text: string): string {
  return `${task || 'Summarize the text.'}\nAnswer concisely.\n\nText:\n"""\n${text}\n"""`;
}

/** Merges overlapping positional findings into spans (highest-priority type wins), sorted by start. */
function mergeFindings(findings: LeakFinding[]): { start: number; end: number; type: EntityType }[] {
  const spans = findings
    .filter((f) => f.start !== undefined && f.end !== undefined && f.end > f.start)
    .map((f) => ({ start: f.start!, end: f.end!, type: f.type }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const out: { start: number; end: number; type: EntityType }[] = [];
  for (const s of spans) {
    const last = out[out.length - 1];
    if (last && s.start < last.end) {
      last.end = Math.max(last.end, s.end);
      if (TYPE_PRIORITY[s.type] > TYPE_PRIORITY[last.type]) last.type = s.type;
    } else {
      out.push({ ...s });
    }
  }
  return out;
}

/** Applies `re` to the text between tokens only, so a value never rewrites part of a token. */
function replaceOutsideTokens(text: string, re: RegExp, replacement: () => string): string {
  let out = '';
  let cursor = 0;
  for (const m of text.matchAll(TOKEN_RE)) {
    out += text.slice(cursor, m.index).replace(re, replacement) + m[0];
    cursor = (m.index ?? 0) + m[0].length;
  }
  return out + text.slice(cursor).replace(re, replacement);
}

/**
 * Last line of defence: replaces any vault value or structured identifier still present in a payload
 * with its token, then re-checks. Returns the cleaned payload and the final check.
 * The pattern scan uses every locale pack (see leakCheck), whatever the team enabled for detection.
 */
export function sanitizePayload(
  payload: string,
  vault: TokenVault,
  opts: LeakCheckOptions = {}
): { payload: string; check: LeakCheckResult; remediated: number } {
  let check = leakCheck(payload, vault, opts);
  if (check.ok) return { payload, check, remediated: 0 };
  let out = payload;
  let remediated = 0;
  // 1) Findings with a position, merged when they overlap, replaced right to left (indexes stay valid).
  for (const s of mergeFindings(check.findings).reverse()) {
    out = out.slice(0, s.start) + vault.tokenFor(s.type, out.slice(s.start, s.end)) + out.slice(s.end);
    remediated++;
  }
  // 2) Remaining vault values anywhere in the payload (never inside a token).
  for (const e of vault.entries()) {
    const forms = new Set<string>(e.variants);
    if (e.type === 'PERSON') {
      for (const v of e.variants) {
        for (const w of v.split(/\s+/)) if (w.length >= 4 && !NAME_PARTICLES.has(w.toLowerCase())) forms.add(w);
      }
    }
    for (const form of [...forms].sort((a, b) => b.length - a.length)) {
      const body = form.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
      if (!body) continue;
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'giu');
      out = replaceOutsideTokens(out, re, () => {
        remediated++;
        return e.token;
      });
    }
  }
  check = leakCheck(out, vault, opts);
  return { payload: out, check, remediated };
}

export interface CloudResult {
  text: string;
  grounded?: boolean;
  /** Google Search suggestion chip HTML (must be shown when grounding is used). */
  searchEntryPointHtml?: string;
  sources?: { title?: string; uri?: string }[];
}

export interface RunDeps {
  /** ONLY_ON_DEVICE model. Receives raw text. */
  localGenerate?: GenerateFn;
  /** ONLY_IN_CLOUD model. Receives masked payloads only. */
  cloudGenerate: (maskedPayload: string, opts: { grounding: boolean }) => Promise<CloudResult>;
  sha256?: (s: string) => Promise<string>;
  now?: () => number;
}

export interface RunInput {
  analysis: Analysis;
  masked: MaskedView;
  online: boolean;
  nanoAvailable: boolean;
  routerMode?: RouterMode | string;
  outboxEnabled?: boolean;
  cloudModel?: string;
  surface: Surface;
  allowValues?: string[];
  /** Force a route (e.g. user clicked "send to cloud"); safety rules still apply. */
  forceRoute?: 'local' | 'cloud';
  /** Overrides the seal mode carried by the masked view (defaults to it, then to 'tokens'). */
  sealMode?: SealMode;
  /** Fake mapper for the leak check and the rehydration (fake mode only). */
  fakes?: FakeMapper;
}

export interface OutboxItem {
  id: string;
  createdAt: number;
  payload: string; // masked only
  grounding: boolean;
  cloudModel: string;
  payloadSha256: string;
  entityCounts: Record<string, number>;
  protectionLevel: ProtectionLevel;
  surface: Surface;
}

export type ReceiptDraft = Omit<PrivacyReceipt, 'createdAt' | 'id'>;

export interface RunOutput {
  decision: RouteDecision;
  /** The exact text that left (or would leave) the device. Always masked. */
  payload: string;
  leak: LeakCheckResult;
  remediated: number;
  answer?: string;
  maskedAnswer?: string;
  cloud?: CloudResult;
  receipt?: ReceiptDraft;
  outboxItem?: OutboxItem;
  latencyMs: number;
  error?: string;
}

/** Step 3 — route, call the model, restore locally, build the privacy receipt. */
export async function run(input: RunInput, deps: RunDeps): Promise<RunOutput> {
  const now = deps.now ?? (() => Date.now());
  const sha = deps.sha256 ?? sha256Hex;
  const t0 = now();
  const { analysis, masked } = input;
  const customTerms = analysis.options.customTerms;
  const entityCounts = countByType([...masked.text.entities, ...masked.task.entities]);

  let decision = decideRoute({
    task: analysis.task,
    text: analysis.text,
    nanoAvailable: input.nanoAvailable && !!deps.localGenerate,
    online: input.online,
    mode: input.routerMode,
    outboxEnabled: input.outboxEnabled,
    cloudModel: input.cloudModel,
  });
  if (input.forceRoute === 'cloud' && input.online) {
    decision = { ...decision, route: 'cloud', model: input.cloudModel || decision.model, reason: 'You chose the cloud model; it only sees masked text.' };
  } else if (input.forceRoute === 'local' && input.nanoAvailable && deps.localGenerate) {
    decision = { ...decision, route: 'local', model: 'gemini-nano (on-device)', reason: 'You chose on-device: nothing leaves the device.' };
  }

  // The masked payload is always built and checked, even for local runs (for the receipt and the UI).
  const sealMode: SealMode = input.sealMode ?? masked.sealMode ?? analysis.options.sealMode ?? 'tokens';
  const fakes = sealMode === 'fakes' ? (input.fakes ?? masked.fakes ?? analysis.options.fakes) : undefined;
  const rawPayload = buildCloudPrompt(masked.task.maskedText, masked.text.maskedText, sealMode);
  const { payload, check, remediated } = sanitizePayload(rawPayload, masked.vault, {
    customTerms,
    allowValues: input.allowValues,
    ...(fakes ? { fakes } : {}),
  });
  const payloadSha256 = await sha(payload);
  const base: Omit<RunOutput, 'latencyMs'> = { decision, payload, leak: check, remediated };

  const receiptFor = (route: 'local' | 'cloud', extra: Partial<ReceiptDraft> = {}): ReceiptDraft => ({
    surface: input.surface,
    route,
    entityCounts,
    piiSent: 0,
    payloadSha256,
    latencyMs: now() - t0,
    protectionLevel: analysis.protectionLevel,
    model: decision.model,
    ...extra,
  });

  if (decision.route === 'blocked') {
    return { ...base, latencyMs: now() - t0, error: decision.reason };
  }

  if (decision.route === 'local' && deps.localGenerate) {
    try {
      const answer = await deps.localGenerate(buildLocalPrompt(analysis.task, analysis.text));
      return { ...base, answer, latencyMs: now() - t0, receipt: receiptFor('local') };
    } catch (err) {
      if (!input.online) {
        return { ...base, latencyMs: now() - t0, error: `On-device model failed while offline: ${errMsg(err)}` };
      }
      // Fallback to the cloud is allowed ONLY with the masked payload.
      decision = {
        ...decision,
        route: 'cloud',
        model: input.cloudModel || 'cloud',
        fallback: true,
        reason: `On-device model failed (${errMsg(err)}); fell back to cloud Gemini on masked text.`,
      };
      base.decision = decision;
    }
  }

  // Everything below leaves the device: the leak check must pass.
  if (!check.ok) {
    return {
      ...base,
      decision: { ...decision, route: 'blocked', reason: 'Leak check failed: the payload still contains personal data. Nothing was sent.' },
      latencyMs: now() - t0,
      error: 'leak-check-failed',
    };
  }

  if (decision.route === 'outbox') {
    const outboxItem: OutboxItem = {
      id: `ob_${t0.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      createdAt: t0,
      payload,
      grounding: !!decision.grounding,
      cloudModel: decision.model,
      payloadSha256,
      entityCounts,
      protectionLevel: analysis.protectionLevel,
      surface: input.surface,
    };
    return { ...base, outboxItem, latencyMs: now() - t0 };
  }

  try {
    const cloud = await deps.cloudGenerate(payload, { grounding: !!decision.grounding });
    const restored = rehydrateDetailed(cloud.text, masked.vault, fakes);
    return {
      ...base,
      cloud,
      maskedAnswer: cloud.text,
      answer: restored.text,
      latencyMs: now() - t0,
      receipt: receiptFor('cloud', { grounded: !!cloud.grounded }),
    };
  } catch (err) {
    return { ...base, latencyMs: now() - t0, error: errMsg(err) };
  }
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
