// Turns detections into a masked text using a TokenVault.
import type { Detection, Entity, EntityType, MaskResult, SealMode } from './types';
import { TokenVault, nameWords } from './tokenVault';
import { FakeMapper, type FakeLocale } from './seal/fakeIdentity';
import { resolveOverlaps, filterTypes } from './regexMask';
import { NAME_PARTICLES } from './lexicon';

export interface MaskOptions {
  /** 'tokens' (default) emits [TYPE_n]; 'fakes' emits realistic stand-ins from `fakes`. */
  sealMode?: SealMode;
  /** Mapper that creates and remembers fake identities. Created on demand in fake mode. */
  fakes?: FakeMapper;
  /** Locale applied when a fake is first created for a value. */
  fakeLocale?: FakeLocale | (string & {}) | null;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findAll(text: string, needle: string, type: EntityType, out: Detection[]): void {
  const body = needle.trim().split(/\s+/).map(escapeRe).join('\\s+');
  if (!body) return;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'giu');
  for (const m of text.matchAll(re)) {
    out.push({ type, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, text: m[0], source: 'propagated' });
  }
}

/**
 * Propagation: once a value is detected anywhere, every other occurrence is masked too.
 * For people, each significant name part ("Benali" from "Youssef Benali", "Berg" from
 * "Pieter van der Berg") is also propagated; particles ("van", "de", "El") are not.
 */
export function propagate(text: string, detections: Detection[]): Detection[] {
  const extra: Detection[] = [];
  const seen = new Set<string>();
  for (const d of detections) {
    const k = `${d.type}:${d.text.toLowerCase()}`;
    if (!seen.has(k) && d.text.trim().length >= 3) {
      seen.add(k);
      findAll(text, d.text, d.type, extra);
    }
    if (d.type === 'PERSON') {
      const parts = d.text.split(/[\s-]+/).filter((p) => {
        const w = nameWords(p)[0];
        return w && w.length >= 3 && !NAME_PARTICLES.has(w) && /^\p{Lu}/u.test(p);
      });
      if (parts.length > 1) {
        for (const p of parts) {
          const pk = `PERSON:${p.toLowerCase()}`;
          if (seen.has(pk)) continue;
          seen.add(pk);
          findAll(text, p, 'PERSON', extra);
        }
      }
    }
  }
  return [...detections, ...extra];
}

/**
 * Builds the masked text. Detections are propagated, filtered by type (structured identifiers are
 * always kept), then overlapping spans are merged. The vault always receives the originals, in
 * both seal modes, so the leak check guards the same values. In fake mode the masked text carries
 * fakes while each entity keeps its token and original text plus the fake string.
 */
export function buildMask(
  text: string,
  detections: Detection[],
  vault: TokenVault,
  types?: EntityType[],
  opts: MaskOptions = {}
): MaskResult {
  const sealMode: SealMode = opts.sealMode ?? 'tokens';
  const resolved = resolveOverlaps(text, filterTypes(propagate(text, detections), types));
  const tokens = vault.assign(resolved);
  const mapper = sealMode === 'fakes' ? (opts.fakes ?? new FakeMapper()) : undefined;
  const entities: Entity[] = resolved.map((d, i) => ({
    id: `${d.start}-${d.end}`,
    type: d.type,
    text: d.text,
    start: d.start,
    end: d.end,
    token: tokens[i],
    ...(mapper ? { fake: mapper.toFake(d.type, d.text, opts.fakeLocale) } : {}),
    source: d.source,
    confidence: d.confidence,
  }));
  const surface = (e: Entity): string => (sealMode === 'fakes' && e.fake ? e.fake : e.token);
  let masked = '';
  let cursor = 0;
  for (const e of entities) {
    masked += text.slice(cursor, e.start) + surface(e);
    cursor = e.end;
  }
  masked += text.slice(cursor);
  return {
    maskedText: masked,
    entities,
    tokensCount: new Set(entities.map((e) => e.token)).size,
    originalText: text,
    sealMode,
  };
}

/**
 * Rebuilds the masked text while some entities are left visible on purpose (user un-masked them).
 * In fake mode the sealed surface is the fake string (falling back to the token when missing).
 */
export function applyMask(
  text: string,
  entities: Entity[],
  unmaskedIds: Set<string> = new Set(),
  sealMode: SealMode = 'tokens'
): string {
  let out = '';
  let cursor = 0;
  for (const e of [...entities].sort((a, b) => a.start - b.start)) {
    const sealed = sealMode === 'fakes' && e.fake ? e.fake : e.token;
    out += text.slice(cursor, e.start) + (unmaskedIds.has(e.id) ? e.text : sealed);
    cursor = e.end;
  }
  return out + text.slice(cursor);
}

/** Counts occurrences per type. */
export function countByType(entities: Pick<Entity, 'type'>[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of entities) out[e.type] = (out[e.type] ?? 0) + 1;
  return out;
}
