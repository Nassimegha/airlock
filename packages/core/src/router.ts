// Router: decides where a request runs, with a one-line reason shown to the user.
//   local  -> Gemini Nano on-device (raw text allowed, nothing leaves the device)
//   cloud  -> Gemini in the cloud, masked text only
//   outbox -> offline without Nano: masked request queued until the network is back
//   blocked-> nothing can run safely
import type { RouteDecision } from './types';

export type RouterMode = 'auto' | 'local_first' | 'cloud_first' | 'local_only';

export interface RouteInput {
  task: string;
  text: string;
  nanoAvailable: boolean;
  online: boolean;
  mode?: RouterMode | string;
  outboxEnabled?: boolean;
  cloudModel?: string;
  /** Max characters Nano handles comfortably in one prompt. */
  localMaxChars?: number;
}

export interface TaskProfile {
  kind: 'simple' | 'heavy';
  label: string;
  grounding: boolean;
}

const SIMPLE: [RegExp, string][] = [
  [/\b(summari[sz]e|summary|tl;?dr|recap|résum)/i, 'summary'],
  [/\b(translat|tradui)/i, 'translation'],
  [/\b(fix|correct|proofread|grammar|spelling|typos?)\b/i, 'proofreading'],
  [/\b(rephrase|reword|rewrite|paraphrase|simplif|shorten|make it (shorter|clearer|polite))/i, 'rewrite'],
  [/\b(extract|list|bullet|key points|action items|to-?dos?)\b/i, 'extraction'],
  [/\b(classif|categori[sz]e|tag|label|sentiment|detect (the )?language|title)/i, 'classification'],
];

const HEAVY: [RegExp, string][] = [
  [/\b(draft|write|compose|prepare)\b/i, 'drafting'],
  [/\b(analy[sz]e|analysis|assess|evaluate|review|audit)\b/i, 'analysis'],
  [/\b(advi[sc]e|recommend|strategy|plan|negotiat|argue|defen[cs]e)\b/i, 'advice'],
  [/\b(legal|law|labou?r code|article|regulation|complian|contract|liabilit|court)\b/i, 'legal reasoning'],
  [/\b(compare|calculate|estimate|step by step|reason)\b/i, 'reasoning'],
];

const GROUNDING =
  /\b(latest|current|currently|today|this year|recent|news|up[- ]to[- ]date|law|labou?r code|regulation|article \d+|official|according to|look up|search|cite|sources?|202\d)\b/i;

export function classifyTask(task: string): TaskProfile {
  const t = task.trim();
  const heavy = HEAVY.find(([re]) => re.test(t));
  const simple = SIMPLE.find(([re]) => re.test(t));
  const grounding = GROUNDING.test(t);
  // When both match ("list the next steps under labour law"), the heavy intent wins,
  // except light "reasoning" words next to a simple verb ("summarize and compare").
  if (heavy && (!simple || grounding || heavy[1] !== 'reasoning')) {
    return { kind: 'heavy', label: heavy[1], grounding };
  }
  if (simple) return { kind: 'simple', label: simple[1], grounding };
  // Unknown or empty task: treat as heavy so the stronger model handles it (masked).
  return { kind: t ? 'heavy' : 'simple', label: t ? 'open-ended task' : 'summary', grounding };
}

export function decideRoute(input: RouteInput): RouteDecision {
  const cloudModel = input.cloudModel || 'gemini-3.5-flash-lite';
  const local = 'gemini-nano (on-device)';
  const mode = (input.mode || 'auto') as RouterMode;
  const max = input.localMaxChars ?? 4000;
  const profile = classifyTask(input.task);
  const long = input.text.length > max;

  if (!input.online) {
    if (input.nanoAvailable) {
      return { route: 'local', model: local, reason: 'Offline: running fully on-device with Gemini Nano.' };
    }
    if (input.outboxEnabled !== false) {
      return {
        route: 'outbox',
        model: cloudModel,
        grounding: profile.grounding,
        reason: 'Offline and no on-device model: the masked request waits in the outbox until you are back online.',
      };
    }
    return { route: 'blocked', model: '-', reason: 'Offline, no on-device model and the outbox is disabled.' };
  }

  if (mode === 'local_only') {
    return input.nanoAvailable
      ? { route: 'local', model: local, reason: 'Team policy: on-device only.' }
      : { route: 'blocked', model: '-', reason: 'Team policy requires on-device AI, but Gemini Nano is not available here.' };
  }

  if (!input.nanoAvailable) {
    return {
      route: 'cloud',
      model: cloudModel,
      grounding: profile.grounding,
      reason: 'No on-device model: cloud Gemini answers from the rule-masked text (Basic protection).',
    };
  }

  if (mode === 'cloud_first') {
    return { route: 'cloud', model: cloudModel, grounding: profile.grounding, reason: 'Team policy prefers the cloud model; it only sees masked text.' };
  }

  if (profile.grounding) {
    return {
      route: 'cloud',
      model: cloudModel,
      grounding: true,
      reason: `Needs fresh facts (${profile.label}): cloud Gemini with Google Search, on masked text only.`,
    };
  }

  if ((profile.kind === 'simple' || mode === 'local_first') && !long) {
    return {
      route: 'local',
      model: local,
      reason: `Simple ${profile.label} on a short text: Gemini Nano does it on-device, nothing leaves the device.`,
    };
  }

  return {
    route: 'cloud',
    model: cloudModel,
    reason: long
      ? `Long text (${input.text.length} chars) for ${profile.label}: cloud Gemini on masked text only.`
      : `Complex ${profile.label}: cloud Gemini reasons on masked text only.`,
  };
}
