// Rule-based detection ("Basic protection"). Runs fully on-device, no model needed.
// Covers Moroccan formats (CIN, RIB, MA IBAN, +212 phones) plus international patterns,
// health terms, money, addresses, simple person/org heuristics and team custom terms.
import type { Detection, EntityType, MaskResult, TeamPolicy } from './types';
import { DEFAULT_MASKED_TYPES } from './types';
import { TokenVault } from './tokenVault';
import { buildMask } from './mask';

export interface DetectOptions {
  /** Team custom terms (client names, case numbers, project code names). Always masked. */
  customTerms?: string[];
  /** Entity types to keep. Defaults to DEFAULT_MASKED_TYPES. */
  types?: EntityType[];
}

/** Higher wins when two spans partially overlap. */
export const TYPE_PRIORITY: Record<EntityType, number> = {
  EMAIL: 95,
  IBAN: 90,
  RIB: 88,
  PHONE: 85,
  CIN: 84,
  ID: 80,
  CUSTOM: 75,
  MONEY: 70,
  PERSON: 60,
  ORG: 55,
  ADDRESS: 50,
  HEALTH: 45,
  DATE: 20,
  OTHER: 10,
};

interface Rule {
  type: EntityType;
  re: RegExp;
  /** Capture group holding the sensitive value (default: whole match). */
  group?: number;
  validate?: (value: string) => boolean;
}

// Capitalised word: "Benali", "Ben-Ali", "O'Neil" (but not the possessive in "Chraibi's").
const L = "\\p{Lu}\\p{Ll}+(?:-\\p{L}+|['’]\\p{Lu}\\p{Ll}+)*";
const PARTICLE = '(?:El|Al|Ben|Bel|Ait|Aït|Ou|Bin|el|al|ben|ait|bin)';
const NAME_TAIL = `(?:[ -](?:${L}|${PARTICLE}(?=[ -]\\p{Lu}))){0,3}`;

/** Common first names (Moroccan, Arabic, French, English) used by the Basic-mode person heuristic. */
export const FIRST_NAMES = [
  'Mohamed', 'Mohammed', 'Mohammad', 'Ahmed', 'Youssef', 'Yousef', 'Omar', 'Hassan', 'Hussein', 'Ali',
  'Karim', 'Rachid', 'Said', 'Saïd', 'Mustapha', 'Mustafa', 'Abdellah', 'Abdelkader', 'Abdelaziz',
  'Abderrahim', 'Hamza', 'Mehdi', 'Ayoub', 'Yassine', 'Yassin', 'Anas', 'Amine', 'Ilyas', 'Ismail',
  'Driss', 'Hicham', 'Khalid', 'Nabil', 'Reda', 'Soufiane', 'Tarik', 'Zakaria', 'Adil', 'Jamal',
  'Brahim', 'Ibrahim', 'Othmane', 'Badr', 'Hakim', 'Larbi', 'Nouredine', 'Samir', 'Walid', 'Younes',
  'Fatima', 'Fatiha', 'Khadija', 'Aicha', 'Aïcha', 'Amina', 'Meryem', 'Maryam', 'Salma', 'Imane',
  'Nadia', 'Zineb', 'Zaynab', 'Sara', 'Sarah', 'Hajar', 'Hind', 'Houda', 'Laila', 'Leila', 'Loubna',
  'Malika', 'Naima', 'Nawal', 'Rajae', 'Saida', 'Samira', 'Siham', 'Souad', 'Wafae', 'Yasmine',
  'Ghita', 'Kawtar', 'Asmae', 'Btissam', 'Chaimae', 'Hanane', 'Ilham', 'Karima', 'Latifa', 'Rim',
  'John', 'James', 'Michael', 'David', 'Robert', 'William', 'Thomas', 'Daniel', 'Paul', 'Mark',
  'Mary', 'Anna', 'Emma', 'Laura', 'Julia', 'Sophie', 'Marie', 'Claire', 'Pierre', 'Jean', 'Nicolas',
];

const TITLES = '(?:Mr|Mrs|Ms|Miss|Mx|Dr|Prof|Pr|Mme|Mlle|Me|Maître|Maitre|Docteur|Sir|Madam|M\\.)';
const CUES =
  '(?:named|called|client|Client|patient|Patient|employee|Employee|tenant|plaintiff|defendant|colleague|' +
  'manager|nurse|witness|applicant|candidate|beneficiary|son|daughter|wife|husband|mother|father)';

const HEALTH_TERMS = [
  'diabetes', 'diabetic', 'type 1 diabetes', 'type 2 diabetes', 'hypertension', 'asthma', 'cancer',
  'breast cancer', 'tumou?r', 'leukemia', 'chemotherapy', 'radiotherapy', 'HIV', 'AIDS', 'hepatitis [ABC]?',
  'depression', 'depressive episode', 'major depressive disorder', 'anxiety disorder', 'panic attacks?',
  'burn-?out', 'bipolar disorder', 'schizophrenia', 'epilepsy', 'seizures?', 'pregnant', 'pregnancy',
  'miscarriage', 'sick leave', 'medical leave', 'sick note', 'medical certificate', 'surgery',
  'appendectomy', 'herniated disc', 'fracture', 'covid(?:-19)?', 'tuberculosis', 'insulin',
  'antidepressants?', 'psychiatric', 'psychiatrist', 'psychotherapy', 'rehab', 'disability',
  'migraines?', 'heart attack', 'stroke', 'cardiac arrhythmia', 'kidney failure', 'dialysis',
  'arrêt maladie', 'diabète', 'dépression', 'grossesse', 'chimiothérapie', 'VIH',
];

const MONTHS =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|' +
  'Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?|janvier|février|mars|avril|mai|juin|juillet|août|septembre|' +
  'octobre|novembre|décembre)';

const NUM = '(?:\\d{1,3}(?:[ ,.\\u00A0\\u202F]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)';
const CUR_PRE = '(?:MAD|DHS?|Dhs?|EUR|USD|GBP|€|\\$|£)';
const CUR_POST = '(?:€|(?:MAD|DHS?|Dhs?|dirhams?|euros?|EUR|USD|GBP|dollars?)(?![\\p{L}]))';

const digitCount = (s: string) => (s.match(/\d/g) || []).length;

const RULES: Rule[] = [
  { type: 'EMAIL', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g },
  {
    type: 'IBAN',
    re: /\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){2,7}(?:[ -]?[A-Z0-9]{1,3})?\b/g,
    validate: (v) => {
      const c = v.replace(/[ -]/g, '');
      if (c.startsWith('MA')) return c.length === 28;
      return c.length >= 15 && c.length <= 34 && digitCount(c) >= 10;
    },
  },
  // Moroccan RIB: 24 digits (bank 3, city 3, account 16, key 2), optional separators.
  { type: 'RIB', re: /(?<![\d][ .-]?)\b\d(?:[ .-]?\d){23}\b(?![ .-]?\d)/g },
  // Moroccan phones: +212 / 00212 / 0 then 5, 6 or 7 and 8 digits.
  {
    type: 'PHONE',
    re: /(?:(?:\+|\b00)212[ .-]?(?:\(0\)[ .-]?)?|\b0)[5-7](?:[ .-]?\d){8}\b/g,
  },
  // International phones in + format.
  {
    type: 'PHONE',
    re: /\+(?!212)\d{1,3}(?:[ .-]?\(?\d{1,4}\)?){2,5}\b/g,
    validate: (v) => digitCount(v) >= 8 && digitCount(v) <= 15,
  },
  // Moroccan CIN: 1-2 uppercase letters + 5-6 digits (e.g. BE 784512, AB123456).
  { type: 'CIN', re: /\b[A-Z]{1,2}[ -]?\d{5,6}\b/g },
  // Case numbers, file references, CNSS, passport numbers.
  {
    type: 'ID',
    re: /\b(?:[Dd]ossier|[Cc]ase|[Ff]ile|[Rr]ef(?:erence)?|[Rr]éf(?:érence)?|[Mm]atter|CNSS|CNOPS|[Pp]assport|[Pp]asseport|[Cc]ontract|[Cc]ontrat|[Ii]nvoice|[Ff]acture|[Pp]olicy|[Cc]laim|[Ee]mployee ID|[Mm]atricule|[Ll]icen[cs]e)\s*(?:n°|nº|no\.?|number|num\.?|#|:)?\s*([A-Z0-9][A-Za-z0-9/.-]*\d[A-Za-z0-9/-]*)/g,
    group: 1,
    validate: (v) => v.length >= 3,
  },
  { type: 'ID', re: /\b[Nn][°º]\s*([A-Z0-9][A-Za-z0-9/.-]*\d[A-Za-z0-9/-]*)/g, group: 1 },
  {
    type: 'MONEY',
    re: new RegExp(`${CUR_PRE}\\s?${NUM}|(?<![\\d.,])${NUM}\\s?${CUR_POST}`, 'gu'),
  },
  {
    type: 'DATE',
    re: new RegExp(
      `\\b\\d{1,2}[/.-]\\d{1,2}[/.-](?:\\d{4}|\\d{2})\\b|\\b\\d{1,2}(?:st|nd|rd|th|er)?\\s+${MONTHS}\\.?,?\\s+\\d{4}\\b|\\b${MONTHS}\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}\\b`,
      'giu'
    ),
  },
  {
    type: 'HEALTH',
    re: new RegExp(`(?<![\\p{L}])(?:${HEALTH_TERMS.join('|')})(?![\\p{L}])`, 'giu'),
  },
  {
    type: 'HEALTH',
    re: /\b(?:diagnosed with|suffers? from|suffering from|treated for|treatment for|history of)\s+([a-z][a-z0-9 '-]{2,40}?)(?=[,.;:\n)]|\s+(?:and|since|for|in|at|which|that)\b|$)/gi,
    group: 1,
  },
  {
    type: 'ADDRESS',
    re: /(?<![\p{L}])(?:\d{1,4}(?:\s?(?:bis|ter))?,?\s+)?(?:rue|avenue|av\.|boulevard|bd|blvd|street|road|lane|allée|place|hay|derb|lotissement|lot\.?|résidence|residence|immeuble|imm\.|apt\.?|appt\.?|apartment)\s+[\p{L}\d'’.-]+(?:\s+[\p{L}\d'’-]+){0,5}?(?=\s*[,.;\n)]|\s+(?:in|à|at|on|and|et|near)\b|$)(?:,\s*\d{5}\s+\p{Lu}[\p{L}-]+)?/giu,
  },
  // Postal code + city, e.g. "20250 Casablanca".
  { type: 'ADDRESS', re: /\b\d{5}\s+(?:Casablanca|Rabat|Marrakech|Fès|Fes|Tanger|Tangier|Agadir|Meknès|Meknes|Oujda|Kénitra|Kenitra|Tétouan|Tetouan|Salé|Sale|Mohammedia|El Jadida|Nador|Settat|Béni Mellal)\b/gu },
  {
    type: 'PERSON',
    re: new RegExp(`(?<![\\p{L}])${TITLES}\\.?\\s+(${L}${NAME_TAIL}|\\p{Lu}{2,}(?:\\s+\\p{Lu}{2,})?)`, 'gu'),
    group: 1,
  },
  {
    type: 'PERSON',
    re: new RegExp(`(?<![\\p{L}])(?:${FIRST_NAMES.join('|')})(?![\\p{L}])${NAME_TAIL}`, 'gu'),
  },
  {
    type: 'PERSON',
    re: new RegExp(`(?<![\\p{L}])${CUES}\\s+(${L}(?:\\s+${L}){0,2})`, 'gu'),
    group: 1,
  },
  {
    type: 'ORG',
    re: new RegExp(
      `(?<![\\p{L}])(?:${L}|\\p{Lu}{2,})(?:\\s+(?:${L}|\\p{Lu}{2,}|&|of|de|du)){0,4}\\s+(?:SARL|SA|SAS|SARLAU|Ltd|LLC|Inc|GmbH|Group|Groupe|Holding|Corp|Corporation|Clinic|Clinique|Hospital|Hôpital|Assurances?|Insurance|Bank|Banque)(?![\\p{L}])`,
      'gu'
    ),
  },
  {
    type: 'ORG',
    re: /(?<![\p{L}])(?:Attijariwafa(?: Bank)?|BMCE(?: Bank)?|Bank of Africa|Banque Populaire|CIH Bank|Crédit du Maroc|BMCI|Saham|Wafa Assurance|RMA Watanya|Clinique [\p{Lu}][\p{L}-]+(?:\s+[\p{Lu}][\p{L}-]+)?|Cabinet [\p{Lu}][\p{L}-]+(?:\s+[\p{Lu}][\p{L}-]+)?)(?![\p{L}])/gu,
  },
];

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Builds a tolerant regex for a team custom term. Terms ending with n°/#/: also swallow the code that follows. */
export function customTermRegex(term: string): RegExp | null {
  const t = term.trim();
  if (t.length < 2) return null;
  const body = t.split(/\s+/).map(escapeRe).join('\\s+');
  const startB = /^[\p{L}\p{N}]/u.test(t) ? '(?<![\\p{L}\\p{N}])' : '';
  const takesCode = /(?:n°|nº|no\.?|#|:|number)$/iu.test(t);
  const tail = takesCode
    ? '(?:\\s*[\\p{L}\\p{N}][\\p{L}\\p{N}/-]*\\p{N}[\\p{L}\\p{N}/-]*)?'
    : /[\p{L}\p{N}]$/u.test(t)
      ? '(?![\\p{L}\\p{N}])'
      : '';
  return new RegExp(`${startB}${body}${tail}`, 'giu');
}

function runRule(text: string, rule: Rule, out: Detection[]): void {
  rule.re.lastIndex = 0;
  for (const m of text.matchAll(rule.re)) {
    let value = m[0];
    let start = m.index ?? 0;
    if (rule.group) {
      const g = m[rule.group];
      if (!g) continue;
      start = start + m[0].indexOf(g);
      value = g;
    }
    // Trim trailing punctuation / spaces that patterns may catch.
    const trimmed = value.replace(/[\s.,;:'’-]+$/u, '');
    if (!trimmed) continue;
    if (rule.validate && !rule.validate(trimmed)) continue;
    out.push({ type: rule.type, start, end: start + trimmed.length, text: trimmed, source: 'rule' });
  }
}

/** Raw detections from all rules, before overlap resolution. */
export function detectRaw(text: string, opts: DetectOptions = {}): Detection[] {
  const out: Detection[] = [];
  for (const rule of RULES) runRule(text, rule, out);
  for (const term of opts.customTerms ?? []) {
    const re = customTermRegex(term);
    if (!re) continue;
    for (const m of text.matchAll(re)) {
      const value = m[0].replace(/[\s.,;:]+$/u, '');
      if (!value) continue;
      out.push({ type: 'CUSTOM', start: m.index ?? 0, end: (m.index ?? 0) + value.length, text: value, source: 'custom' });
    }
  }
  return out;
}

/**
 * Overlap resolution: overlapping spans are merged into one span covering their union (so nothing
 * leaks at the edges). The type is taken from the highest-priority span that covers the whole
 * union, or else from the highest-priority span in the cluster.
 */
export function resolveOverlaps(text: string, detections: Detection[]): Detection[] {
  const sorted = [...detections]
    .filter((d) => d.end > d.start)
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const result: Detection[] = [];
  let cluster: Detection[] = [];
  let cEnd = -1;

  const flush = () => {
    if (!cluster.length) return;
    const start = Math.min(...cluster.map((d) => d.start));
    const end = Math.max(...cluster.map((d) => d.end));
    const byPriority = (a: Detection, b: Detection) =>
      TYPE_PRIORITY[b.type] - TYPE_PRIORITY[a.type] || (b.confidence ?? 0) - (a.confidence ?? 0);
    const covering = cluster.filter((d) => d.start === start && d.end === end).sort(byPriority);
    const winner = covering[0] ?? [...cluster].sort(byPriority)[0];
    result.push({ ...winner, start, end, text: text.slice(start, end) });
    cluster = [];
  };

  for (const d of sorted) {
    if (d.start < cEnd) {
      cluster.push(d);
      cEnd = Math.max(cEnd, d.end);
    } else {
      flush();
      cluster = [d];
      cEnd = d.end;
    }
  }
  flush();
  return result;
}

/** Keeps only the allowed types (CUSTOM is always kept). */
export function filterTypes(detections: Detection[], types?: EntityType[]): Detection[] {
  const allowed = new Set<EntityType>(types && types.length ? types : DEFAULT_MASKED_TYPES);
  allowed.add('CUSTOM');
  return detections.filter((d) => allowed.has(d.type));
}

/** Rule-based detection with overlap resolution and type filtering. */
export function detectRegex(text: string, opts: DetectOptions = {}): Detection[] {
  return filterTypes(resolveOverlaps(text, detectRaw(text, opts)), opts.types);
}

/** Convenience: rule-only masking with a fresh vault (Basic protection). */
export function regexMask(
  text: string,
  policy?: Pick<TeamPolicy, 'customTerms' | 'entityTypes'> | DetectOptions,
  vault: TokenVault = new TokenVault()
): MaskResult {
  const opts: DetectOptions =
    policy && 'entityTypes' in policy
      ? { customTerms: policy.customTerms, types: policy.entityTypes }
      : (policy as DetectOptions | undefined) ?? {};
  return buildMask(text, detectRegex(text, opts), vault, opts.types);
}
