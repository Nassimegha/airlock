// Firebase wiring shared by the web app and the extension.
// Import from '@airlock/core/firebase' (kept out of the pure '@airlock/core' entry).
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, CustomProvider, type AppCheck } from 'firebase/app-check';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import {
  getRemoteConfig,
  fetchAndActivate,
  getValue,
  activate,
  onConfigUpdate,
  type RemoteConfig,
} from 'firebase/remote-config';
import {
  getAI,
  GoogleAIBackend,
  getGenerativeModel,
  InferenceMode,
  InferenceSource,
  type GenerativeModel,
  type HybridParams,
} from 'firebase/ai';
import { NANO_RESPONSE_SCHEMA, type GenerateFn } from './nanoMask';
import type { CloudResult } from './pipeline';
import type { EntityType, SealMode } from './types';
import { DEFAULT_MASKED_TYPES, normalizeEntityTypes } from './types';

export type AIInstance = ReturnType<typeof getAI>;

const env = (import.meta as any).env ?? {};
const getEnv = (key: string): string => (env[key] as string) || '';

export const firebaseConfig = {
  apiKey: getEnv('VITE_FIREBASE_API_KEY'),
  authDomain: getEnv('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: getEnv('VITE_FIREBASE_PROJECT_ID'),
  appId: getEnv('VITE_FIREBASE_APP_ID'),
  storageBucket: getEnv('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: getEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
};

/** True inside the Chrome extension (side panel, service worker). */
export const isExtension =
  typeof location !== 'undefined' && location.protocol === 'chrome-extension:';

export const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// ---------------------------------------------------------------------------------------------
// App Check
// Web: reCAPTCHA Enterprise (enforced on AI Logic). Dev builds use the registered debug token.
// Extension: MV3 forbids remote scripts, so reCAPTCHA cannot load. The unpacked hackathon build
// uses the registered debug token; a store build would mint tokens via a backend CustomProvider.
// ---------------------------------------------------------------------------------------------
export let appCheck: AppCheck | undefined;
if (typeof window !== 'undefined') {
  try {
    const recaptchaKey = getEnv('VITE_RECAPTCHA_ENTERPRISE_KEY');
    const debugToken = getEnv('VITE_APPCHECK_DEBUG_TOKEN');
    if ((env.DEV || isExtension) && debugToken) {
      (self as any).FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
    } else if (env.DEV) {
      (self as any).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    const provider = isExtension
      ? new CustomProvider({
          getToken: () => Promise.reject(new Error('Extension uses the App Check debug provider')),
        })
      : recaptchaKey
        ? new ReCaptchaEnterpriseProvider(recaptchaKey)
        : undefined;
    if (provider) appCheck = initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
  } catch (err) {
    console.warn('App Check init warning:', err);
  }
}

// Firestore with an offline persistent cache.
export let db: Firestore;
try {
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
} catch {
  db = getFirestore(app);
}

// ---------------------------------------------------------------------------------------------
// Remote Config (with real-time updates)
// ---------------------------------------------------------------------------------------------
export interface RemoteSettings {
  cloudModel: string;
  routerMode: string;
  maskedEntityTypes: EntityType[];
  featureOutbox: boolean;
  featureGrounding: boolean;
  /** Emergency switch: when true, no cloud call is made at all. */
  killSwitchCloud: boolean;
  /** Default sealing style for teams whose policy does not set one. */
  fakeIdentityDefault: SealMode;
}

export const REMOTE_DEFAULTS = {
  cloud_model: 'gemini-3.5-flash-lite',
  router_mode: 'auto',
  masked_entity_types: DEFAULT_MASKED_TYPES.join(','),
  feature_outbox: true,
  feature_grounding: true,
  kill_switch_cloud: false,
  fake_identity_default: 'tokens',
};

export let remoteConfig: RemoteConfig | undefined;
if (typeof window !== 'undefined') {
  try {
    remoteConfig = getRemoteConfig(app);
    remoteConfig.settings.minimumFetchIntervalMillis = env.DEV ? 60000 : 600000;
    remoteConfig.defaultConfig = REMOTE_DEFAULTS;
  } catch (err) {
    console.warn('Remote Config init warning:', err);
  }
}

export function readRemoteSettings(): RemoteSettings {
  const str = (k: keyof typeof REMOTE_DEFAULTS) =>
    remoteConfig ? getValue(remoteConfig, k).asString() : String(REMOTE_DEFAULTS[k]);
  const bool = (k: keyof typeof REMOTE_DEFAULTS) =>
    remoteConfig ? getValue(remoteConfig, k).asBoolean() : Boolean(REMOTE_DEFAULTS[k]);
  const fakeDefault = str('fake_identity_default');
  return {
    cloudModel: str('cloud_model') || REMOTE_DEFAULTS.cloud_model,
    routerMode: str('router_mode') || 'auto',
    maskedEntityTypes: normalizeEntityTypes(str('masked_entity_types').split(',')),
    featureOutbox: bool('feature_outbox'),
    featureGrounding: bool('feature_grounding'),
    killSwitchCloud: bool('kill_switch_cloud'),
    fakeIdentityDefault: fakeDefault === 'fakes' ? 'fakes' : 'tokens',
  };
}

/** Fetches once, then listens for live updates (Remote Config real-time). Returns an unsubscribe. */
export function watchRemoteSettings(cb: (s: RemoteSettings) => void): () => void {
  if (!remoteConfig) {
    cb(readRemoteSettings());
    return () => {};
  }
  const rc = remoteConfig;
  cb(readRemoteSettings());
  fetchAndActivate(rc)
    .then(() => cb(readRemoteSettings()))
    .catch((err) => console.warn('Remote Config fetch failed (defaults kept):', err));
  try {
    return onConfigUpdate(rc, {
      next: () => {
        activate(rc).then(() => cb(readRemoteSettings()));
      },
      error: (err) => console.warn('Remote Config live updates unavailable:', err),
      complete: () => {},
    });
  } catch (err) {
    console.warn('Remote Config live updates unavailable:', err);
    return () => {};
  }
}

// ---------------------------------------------------------------------------------------------
// Firebase AI Logic — hybrid inference
// ---------------------------------------------------------------------------------------------
export const ai = getAI(app, { backend: new GoogleAIBackend() });

const TEXT_ONLY = {
  expectedInputs: [{ type: 'text' as const, languages: ['en'] }],
  expectedOutputs: [{ type: 'text' as const, languages: ['en'] }],
};

export interface HybridModels {
  localOnly: GenerativeModel;
  preferLocal: GenerativeModel;
  cloudOnly: GenerativeModel;
}

/** The three hybrid modes, used by the /debug page. */
export function getModels(aiService: AIInstance = ai, cloudModel = REMOTE_DEFAULTS.cloud_model): HybridModels {
  return {
    localOnly: getGenerativeModel(aiService, {
      mode: InferenceMode.ONLY_ON_DEVICE,
      onDeviceParams: { createOptions: TEXT_ONLY },
    }),
    preferLocal: getGenerativeModel(aiService, {
      mode: InferenceMode.PREFER_ON_DEVICE,
      onDeviceParams: { createOptions: TEXT_ONLY },
      inCloudParams: { model: cloudModel },
    }),
    cloudOnly: getGenerativeModel(aiService, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: { model: cloudModel },
    }),
  };
}

let nanoMaskModel: GenerativeModel | undefined;
let nanoLocalModel: GenerativeModel | undefined;

/** ONLY_ON_DEVICE model with structured JSON output, used to detect sensitive spans. Raw text allowed. */
export const nanoGenerate: GenerateFn = async (prompt) => {
  nanoMaskModel ??= getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: {
      createOptions: TEXT_ONLY,
      promptOptions: { responseConstraint: NANO_RESPONSE_SCHEMA },
    },
  } satisfies HybridParams);
  const res = await nanoMaskModel.generateContent(prompt);
  return res.response.text();
};

/** ONLY_ON_DEVICE model for answering simple tasks fully on-device. Raw text allowed. */
export const localGenerate: GenerateFn = async (prompt) => {
  nanoLocalModel ??= getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: { createOptions: TEXT_ONLY },
  });
  const res = await nanoLocalModel.generateContent(prompt);
  return res.response.text();
};

const cloudModels = new Map<string, GenerativeModel>();

/** Shown when the cloud kill switch refuses a request. Carries no request content. */
export const CLOUD_KILL_SWITCH_MESSAGE =
  'Cloud AI is paused by remote config. Nothing was sent; try again later or use the on-device route.';

/**
 * ONLY_IN_CLOUD model. MUST only be called with a masked payload that passed leakCheck
 * (pipeline.run() guarantees this). Uses Google Search grounding when asked; if the model
 * refuses grounding, retries once without it. Refuses immediately when the
 * kill switch is on, before any network call.
 */
export function makeCloudGenerate(
  getModelName: () => string,
  allowGrounding: () => boolean = () => true,
  isCloudKilled: () => boolean = () => false
) {
  return async (maskedPayload: string, opts: { grounding: boolean }): Promise<CloudResult> => {
    if (isCloudKilled()) throw new Error(CLOUD_KILL_SWITCH_MESSAGE);
    const modelName = getModelName() || REMOTE_DEFAULTS.cloud_model;
    const grounding = opts.grounding && allowGrounding();
    const key = `${modelName}|${grounding}`;
    let model = cloudModels.get(key);
    if (!model) {
      model = getGenerativeModel(ai, {
        mode: InferenceMode.ONLY_IN_CLOUD,
        inCloudParams: { model: modelName, ...(grounding ? { tools: [{ googleSearch: {} }] } : {}) },
      });
      cloudModels.set(key, model);
    }
    try {
      const res = await model.generateContent(maskedPayload);
      const cand = res.response.candidates?.[0];
      const gm = cand?.groundingMetadata;
      return {
        text: res.response.text(),
        grounded: !!gm?.groundingChunks?.length || !!gm?.webSearchQueries?.length,
        searchEntryPointHtml: gm?.searchEntryPoint?.renderedContent,
        sources: (gm?.groundingChunks ?? [])
          .map((c) => ({ title: c.web?.title, uri: c.web?.uri }))
          .filter((s) => s.uri),
      };
    } catch (err) {
      if (grounding) return makeCloudGenerate(getModelName, () => false, isCloudKilled)(maskedPayload, { grounding: false });
      throw err;
    }
  };
}

// ---------------------------------------------------------------------------------------------
// Gemini Nano availability (Chrome Prompt API)
// ---------------------------------------------------------------------------------------------
export type NanoStatus = 'available' | 'downloadable' | 'downloading' | 'unavailable';

function mapAvailability(avail: string): NanoStatus {
  if (avail === 'readily' || avail === 'available') return 'available';
  if (avail === 'after-download' || avail === 'downloadable') return 'downloadable';
  if (avail === 'downloading') return 'downloading';
  return 'unavailable';
}

export async function getNanoStatus(): Promise<NanoStatus> {
  try {
    const g = globalThis as any;
    if (g.LanguageModel?.availability) {
      try {
        return mapAvailability(await g.LanguageModel.availability(TEXT_ONLY));
      } catch {
        return mapAvailability(await g.LanguageModel.availability());
      }
    }
    if (g.ai?.languageModel?.availability) return mapAvailability(await g.ai.languageModel.availability());
    if (g.ai?.languageModel?.capabilities) return mapAvailability((await g.ai.languageModel.capabilities()).available);
    return 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/** Starts the Nano download when the browser says it is downloadable (needs a user gesture in Chrome). */
export async function downloadNano(onProgress?: (pct: number) => void): Promise<NanoStatus> {
  const g = globalThis as any;
  if (!g.LanguageModel?.create) return 'unavailable';
  const session = await g.LanguageModel.create({
    ...TEXT_ONLY,
    monitor(m: any) {
      m.addEventListener('downloadprogress', (e: any) => onProgress?.(Math.round((e.loaded ?? 0) * 100)));
    },
  });
  session.destroy?.();
  return getNanoStatus();
}

export { InferenceMode, InferenceSource, GoogleAIBackend, getGenerativeModel, type GenerativeModel };
