// Token vault: maps sensitive values to stable tokens like [PERSON_1]. Lives only on the device.
// - The same value always gets the same token (normalised: case, accents, spacing, phone prefixes).
// - Name aliases merge: "Benali" or "Mr Benali" reuse the token of "Youssef Benali".
import type { Detection, EntityType } from './types';

export interface VaultEntry {
  token: string; // e.g. "[PERSON_1]"
  type: EntityType;
  /** Longest original form seen; used when restoring. */
  value: string;
  /** Every original form seen (for the leak check). */
  variants: Set<string>;
  /** Normalised keys that resolve to this entry. */
  keys: Set<string>;
}

const NAME_LIKE: EntityType[] = ['PERSON', 'CUSTOM', 'ORG'];
const TITLE_WORDS = new Set([
  'mr', 'mrs', 'ms', 'miss', 'mx', 'dr', 'prof', 'pr', 'mme', 'mlle', 'me', 'maitre', 'docteur', 'sir', 'madam', 'm',
]);
const PARTICLES = new Set(['el', 'al', 'ben', 'bel', 'ait', 'ou', 'bin', 'bint', 'de', 'du', 'la', 'le']);

export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Significant words of a name (lowercase, no accents, no titles). */
export function nameWords(text: string): string[] {
  return stripAccents(text.toLowerCase())
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .split(/[\s'-]+/)
    .filter((w) => w && !TITLE_WORDS.has(w));
}

export function normalizeValue(type: EntityType, text: string): string {
  const t = text.trim();
  switch (type) {
    case 'PHONE': {
      const d = t.replace(/\D/g, '');
      // +212 6xx / 00212 6xx / 06xx all map to the same 9 trailing digits.
      return d.length >= 9 ? d.slice(-9) : d;
    }
    case 'RIB':
    case 'IBAN':
    case 'CIN':
    case 'ID':
      return t.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    case 'MONEY':
      return t.replace(/[\s\u00A0\u202F]/g, '').toUpperCase();
    case 'EMAIL':
      return t.toLowerCase();
    default:
      return nameWords(t).join(' ');
  }
}

/** Accepts "[PERSON_1]", "PERSON_1", "person 1"... and returns "[PERSON_1]". */
export function canonicalToken(token: string): string | null {
  const m = /([A-Za-z]+)[ _-]?(\d+)/.exec(token);
  if (!m) return null;
  return `[${m[1].toUpperCase()}_${m[2]}]`;
}

export interface SerializedVault {
  counters: Record<string, number>;
  entries: { token: string; type: EntityType; value: string; variants: string[]; keys: string[] }[];
}

export class TokenVault {
  private list: VaultEntry[] = [];
  private byToken = new Map<string, VaultEntry>();
  private byKey = new Map<string, VaultEntry>();
  private counters: Record<string, number> = {};

  get size(): number {
    return this.list.length;
  }

  entries(): VaultEntry[] {
    return [...this.list];
  }

  /** Every original form stored (used by the leak check). */
  values(): { type: EntityType; value: string }[] {
    return this.list.flatMap((e) => [...e.variants].map((value) => ({ type: e.type, value })));
  }

  get(token: string): VaultEntry | undefined {
    const c = canonicalToken(token);
    return c ? this.byToken.get(c) : undefined;
  }

  /** Back-compat setter: registers a value under an explicit token. */
  set(token: string, entity: { type: EntityType; text: string }): void {
    const c = canonicalToken(token) ?? token;
    const entry: VaultEntry = {
      token: c,
      type: entity.type,
      value: entity.text,
      variants: new Set([entity.text]),
      keys: new Set([`${entity.type}:${normalizeValue(entity.type, entity.text)}`]),
    };
    this.addEntry(entry);
  }

  clear(): void {
    this.list = [];
    this.byToken.clear();
    this.byKey.clear();
    this.counters = {};
  }

  /** Token for a single value (creates one if needed). */
  tokenFor(type: EntityType, text: string): string {
    return this.assign([{ type, text, start: 0, end: text.length, source: 'rule' }])[0];
  }

  /**
   * Assigns tokens to detections. Longer names are matched first so short aliases join them,
   * then brand-new entries are numbered in order of first appearance in the text.
   */
  assign(detections: Detection[]): string[] {
    const tokens: string[] = new Array(detections.length);
    const order = detections
      .map((d, i) => ({ d, i, words: nameWords(d.text).length }))
      .sort((a, b) => b.words - a.words || b.d.text.length - a.d.text.length || a.d.start - b.d.start);

    // Pending groups (not yet numbered) are created here and numbered afterwards.
    const pending: { entry: Omit<VaultEntry, 'token'> & { token?: string }; firstStart: number; idx: number[] }[] = [];

    for (const { d, i } of order) {
      const key = `${keyType(d.type)}:${normalizeValue(d.type, d.text)}`;
      const entry: VaultEntry | undefined = this.byKey.get(key) ?? this.findAlias(d);
      if (entry) {
        this.attach(entry, d.text, key);
        tokens[i] = entry.token;
        continue;
      }
      const group = pending.find((p) => p.entry.keys.has(key) || aliasMatch(p.entry, d));
      if (group) {
        group.entry.variants.add(d.text);
        group.entry.keys.add(key);
        if (d.text.length > group.entry.value.length && d.type === group.entry.type) group.entry.value = d.text;
        group.firstStart = Math.min(group.firstStart, d.start);
        group.idx.push(i);
        continue;
      }
      pending.push({
        entry: { type: d.type, value: d.text, variants: new Set([d.text]), keys: new Set([key]) },
        firstStart: d.start,
        idx: [i],
      });
    }

    pending.sort((a, b) => a.firstStart - b.firstStart);
    for (const p of pending) {
      const n = (this.counters[p.entry.type] ?? 0) + 1;
      this.counters[p.entry.type] = n;
      const entry: VaultEntry = { ...p.entry, token: `[${p.entry.type}_${n}]` } as VaultEntry;
      this.addEntry(entry);
      for (const i of p.idx) tokens[i] = entry.token;
    }
    return tokens;
  }

  private addEntry(entry: VaultEntry): void {
    this.list.push(entry);
    this.byToken.set(entry.token, entry);
    for (const k of entry.keys) this.byKey.set(k, entry);
    const m = /_(\d+)\]$/.exec(entry.token);
    if (m) this.counters[entry.type] = Math.max(this.counters[entry.type] ?? 0, Number(m[1]));
  }

  private attach(entry: VaultEntry, text: string, key: string): void {
    entry.variants.add(text);
    if (text.length > entry.value.length && nameWords(text).length > nameWords(entry.value).length) {
      entry.value = text;
    }
    if (!entry.keys.has(key)) {
      entry.keys.add(key);
      this.byKey.set(key, entry);
    }
  }

  private findAlias(d: Detection): VaultEntry | undefined {
    if (!NAME_LIKE.includes(d.type)) return undefined;
    const matches = this.list.filter((e) => aliasMatch(e, d));
    // Ambiguous alias (e.g. "Benali" with two different Benalis): keep it separate.
    return matches.length === 1 ? matches[0] : undefined;
  }

  toJSON(): SerializedVault {
    return {
      counters: { ...this.counters },
      entries: this.list.map((e) => ({
        token: e.token,
        type: e.type,
        value: e.value,
        variants: [...e.variants],
        keys: [...e.keys],
      })),
    };
  }

  static fromJSON(data: SerializedVault): TokenVault {
    const v = new TokenVault();
    for (const e of data.entries) {
      v.addEntry({ ...e, variants: new Set(e.variants), keys: new Set(e.keys) });
    }
    v.counters = { ...v.counters, ...data.counters };
    return v;
  }
}

/** PERSON / CUSTOM / ORG share one key space so a custom term can alias a detected name. */
function keyType(type: EntityType): string {
  return NAME_LIKE.includes(type) ? 'NAME' : type;
}

function aliasMatch(entry: Pick<VaultEntry, 'type' | 'variants'>, d: Detection): boolean {
  if (!NAME_LIKE.includes(entry.type) || !NAME_LIKE.includes(d.type)) return false;
  // ORG only aliases ORG (and custom terms), never people.
  if ((entry.type === 'ORG') !== (d.type === 'ORG') && entry.type !== 'CUSTOM' && d.type !== 'CUSTOM') return false;
  const words = nameWords(d.text).filter((w) => !PARTICLES.has(w) && w.length >= 3);
  if (!words.length) return false;
  for (const v of entry.variants) {
    const vw = new Set(nameWords(v));
    if (words.every((w) => vw.has(w))) return true;
    const vSig = [...vw].filter((w) => !PARTICLES.has(w) && w.length >= 3);
    const dw = new Set(nameWords(d.text));
    if (vSig.length && vSig.every((w) => dw.has(w))) return true;
  }
  return false;
}
