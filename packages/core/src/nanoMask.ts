// On-device detection with Gemini Nano (Firebase AI Logic, InferenceMode.ONLY_ON_DEVICE).
// Nano receives the RAW text, which is allowed because it never leaves the device.
// It returns JSON [{type, text}]; we parse it robustly and locate every span in the original text.
import type { Detection, EntityType } from './types';

/** Calls the on-device model with a prompt and returns its raw text. Must be ONLY_ON_DEVICE. */
export type GenerateFn = (prompt: string) => Promise<string>;

export interface NanoItem {
  type: string;
  text: string;
}

export const NANO_TYPES: EntityType[] = ['PERSON', 'ORG', 'HEALTH', 'ADDRESS', 'ID', 'MONEY', 'DATE', 'OTHER'];

/** JSON schema passed as `responseConstraint` to the Prompt API (structured output). */
export const NANO_RESPONSE_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      type: { type: 'string', enum: NANO_TYPES },
      text: { type: 'string' },
    },
    required: ['type', 'text'],
  },
};

const SYNONYMS: Record<string, EntityType> = {
  NAME: 'PERSON',
  PERSON_NAME: 'PERSON',
  PEOPLE: 'PERSON',
  PER: 'PERSON',
  ORGANIZATION: 'ORG',
  ORGANISATION: 'ORG',
  COMPANY: 'ORG',
  LOCATION: 'ADDRESS',
  LOC: 'ADDRESS',
  PLACE: 'ADDRESS',
  MEDICAL: 'HEALTH',
  CONDITION: 'HEALTH',
  DIAGNOSIS: 'HEALTH',
  AMOUNT: 'MONEY',
  SALARY: 'MONEY',
  IDENTIFIER: 'ID',
  NUMBER: 'ID',
  PHONE_NUMBER: 'PHONE',
  EMAIL_ADDRESS: 'EMAIL',
};

export function normalizeNanoType(raw: string): EntityType | null {
  const t = String(raw || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  const all: EntityType[] = [
    'PERSON', 'ORG', 'HEALTH', 'ADDRESS', 'ID', 'MONEY', 'PHONE', 'EMAIL', 'IBAN', 'CIN', 'RIB', 'DATE', 'CUSTOM', 'OTHER',
  ];
  if ((all as string[]).includes(t)) return t as EntityType;
  return SYNONYMS[t] ?? null;
}

export function buildNanoPrompt(text: string, customTerms: string[] = []): string {
  const terms = customTerms.length ? `\nAlso treat these team terms as sensitive: ${customTerms.join(', ')}.` : '';
  return (
    'You are a privacy filter. Find every piece of personal or confidential data in the text below.\n' +
    'Types: PERSON (names of people, including first names alone), ORG (companies, clinics, banks, courts), ' +
    'HEALTH (illnesses, diagnoses, treatments, sick leave), ADDRESS (streets, neighbourhoods, buildings), ' +
    'ID (case, file, contract or ID numbers), MONEY (amounts, salaries), DATE (birth dates, specific dates), ' +
    'OTHER (anything else that identifies a person).' +
    terms +
    '\nCopy each value EXACTLY as it appears in the text. Do not explain.\n' +
    'Answer only with a JSON array like [{"type":"PERSON","text":"..."}]. Answer [] if nothing is sensitive.\n\n' +
    'Text:\n"""\n' +
    text +
    '\n"""'
  );
}

function tryParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

/** Parses Nano output: plain JSON, fenced JSON, JSON with prose around it, trailing commas, single quotes... */
export function parseNanoJson(raw: string): NanoItem[] {
  if (!raw) return [];
  const s = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const first = s.indexOf('[');
  const last = s.lastIndexOf(']');
  const candidates: string[] = [];
  if (first !== -1 && last > first) candidates.push(s.slice(first, last + 1));
  candidates.push(s);
  if (s.trim().startsWith('{')) candidates.push(`[${s}]`);

  for (const c of candidates) {
    const fixes = [c, c.replace(/,\s*([\]}])/g, '$1'), c.replace(/'/g, '"').replace(/,\s*([\]}])/g, '$1')];
    for (const f of fixes) {
      const v = tryParse(f);
      const items = toItems(v);
      if (items && items.length) return items;
      if (items && Array.isArray(v) && v.length === 0) return [];
    }
  }

  // Last resort: pull "type"/"text" pairs with a regex (handles truncated output).
  const out: NanoItem[] = [];
  const re = /["']?type["']?\s*:\s*["']([A-Za-z_ -]+)["']\s*,\s*["']?text["']?\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  for (const m of s.matchAll(re)) out.push({ type: m[1], text: m[2].replace(/\\"/g, '"') });
  const re2 = /["']?text["']?\s*:\s*"((?:[^"\\]|\\.)*)"\s*,\s*["']?type["']?\s*:\s*["']([A-Za-z_ -]+)["']/g;
  for (const m of s.matchAll(re2)) out.push({ type: m[2], text: m[1].replace(/\\"/g, '"') });
  return out;
}

function toItems(v: unknown): NanoItem[] | null {
  if (!v) return null;
  if (!Array.isArray(v)) {
    // {"entities":[...]} or {"PERSON":["a","b"]}
    if (typeof v === 'object') {
      const obj = v as Record<string, unknown>;
      for (const k of ['entities', 'items', 'results', 'data']) {
        if (Array.isArray(obj[k])) return toItems(obj[k]);
      }
      const out: NanoItem[] = [];
      for (const [k, val] of Object.entries(obj)) {
        if (Array.isArray(val)) for (const t of val) if (typeof t === 'string') out.push({ type: k, text: t });
      }
      return out.length ? out : null;
    }
    return null;
  }
  const out: NanoItem[] = [];
  for (const it of v) {
    if (it && typeof it === 'object') {
      const o = it as Record<string, unknown>;
      const text = o.text ?? o.value ?? o.span ?? o.entity;
      const type = o.type ?? o.label ?? o.category ?? 'OTHER';
      if (typeof text === 'string') out.push({ type: String(type), text });
    }
  }
  return out;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Finds every occurrence of each item in the text (case-insensitive, whitespace-tolerant). Hallucinations are dropped. */
export function locateSpans(text: string, items: NanoItem[], offset = 0): Detection[] {
  const out: Detection[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    const type = normalizeNanoType(it.type);
    const value = (it.text || '').trim().replace(/^["'“”]+|["'“”.,;:]+$/g, '');
    if (!type || value.length < 2 || value.length > 200) continue;
    // A single very common word is not worth masking (and is likely a model mistake).
    if (/^(the|a|an|and|or|he|she|they|him|her|patient|client|employee|doctor)$/i.test(value)) continue;
    const key = `${type}:${value.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const body = value.split(/\s+/).map(escapeRe).join('\\s+');
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'giu');
    for (const m of text.matchAll(re)) {
      const start = (m.index ?? 0) + offset;
      out.push({ type, start, end: start + m[0].length, text: m[0], source: 'nano', confidence: 0.8 });
    }
  }
  return out;
}

/** Splits long texts on paragraph/sentence boundaries so each chunk fits Nano's context. */
export function chunkText(text: string, max = 1800): { text: string; offset: number }[] {
  if (text.length <= max) return [{ text, offset: 0 }];
  const chunks: { text: string; offset: number }[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + max);
    if (end < text.length) {
      const slice = text.slice(start, end);
      const cut = Math.max(slice.lastIndexOf('\n\n'), slice.lastIndexOf('\n'), slice.lastIndexOf('. '));
      if (cut > max * 0.5) end = start + cut + 1;
    }
    chunks.push({ text: text.slice(start, end), offset: start });
    start = end;
  }
  return chunks;
}

export function withTimeout<T>(p: Promise<T>, ms: number, label = 'operation'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

export interface NanoDetectOptions {
  customTerms?: string[];
  timeoutMs?: number;
}

/** Runs Nano on each chunk and returns located detections. Throws if the model fails (caller falls back to Basic). */
export async function nanoDetect(text: string, generate: GenerateFn, opts: NanoDetectOptions = {}): Promise<Detection[]> {
  if (!text.trim()) return [];
  const out: Detection[] = [];
  for (const chunk of chunkText(text)) {
    const raw = await withTimeout(generate(buildNanoPrompt(chunk.text, opts.customTerms)), opts.timeoutMs ?? 30000, 'Gemini Nano');
    out.push(...locateSpans(chunk.text, parseNanoJson(raw), chunk.offset));
  }
  return out;
}

/** Alias kept for the original stub name. Full masking (Nano + rules + vault) lives in pipeline.ts `analyze()`. */
export { nanoDetect as nanoMask };
