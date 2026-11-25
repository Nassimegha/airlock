import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
  type Auth,
} from 'firebase/auth';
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
  type RemoteConfig,
} from 'firebase/remote-config';
import {
  getAI,
  GoogleAIBackend,
  getGenerativeModel,
  InferenceMode,
  InferenceSource,
  type GenerativeModel,
} from 'firebase/ai';
import { useState, useEffect } from 'react';

export type AIInstance = ReturnType<typeof getAI>;

// Read config from Vite environment variables (fallback to empty string if undefined)
const getEnv = (key: string): string => {
  const meta = import.meta as any;
  if (meta && meta.env && meta.env[key]) {
    return meta.env[key] as string;
  }
  return '';
};

export const firebaseConfig = {
  apiKey: getEnv('VITE_FIREBASE_API_KEY'),
  authDomain: getEnv('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: getEnv('VITE_FIREBASE_PROJECT_ID'),
  appId: getEnv('VITE_FIREBASE_APP_ID'),
  storageBucket: getEnv('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: getEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
};

const recaptchaKey = getEnv('VITE_RECAPTCHA_ENTERPRISE_KEY');

// Initialize Firebase App singleton
export const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize App Check
export let appCheck: AppCheck | undefined;
if (typeof window !== 'undefined' && recaptchaKey) {
  try {
    const isDev = (import.meta as any).env?.DEV;
    if (isDev && typeof self !== 'undefined') {
      // A fixed token from .env (registered in App Check â†’ Manage debug tokens)
      // avoids re-registering a new random token for every browser profile.
      (self as any).FIREBASE_APPCHECK_DEBUG_TOKEN = getEnv('VITE_APPCHECK_DEBUG_TOKEN') || true;
    }
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(recaptchaKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn('App Check init warning:', err);
  }
}

// Initialize Auth
export const auth: Auth = getAuth(app);

// Initialize Firestore with offline persistent cache
export let db: Firestore;
try {
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
} catch {
  db = getFirestore(app);
}

// Initialize Remote Config
export let remoteConfig: RemoteConfig | undefined;
if (typeof window !== 'undefined') {
  try {
    const isDev = (import.meta as any).env?.DEV;
    remoteConfig = getRemoteConfig(app);
    remoteConfig.settings.minimumFetchIntervalMillis = isDev ? 60000 : 3600000;
    remoteConfig.defaultConfig = {
      cloud_model: 'gemini-3.5-flash-lite',
      router_mode: 'auto',
      masked_entity_types: 'PERSON,ORG,HEALTH,ADDRESS,ID,MONEY,PHONE,EMAIL,IBAN,CIN,RIB',
      feature_outbox: true,
    };
    fetchAndActivate(remoteConfig).catch((err) => {
      console.warn('Remote Config fetch error (using defaults):', err);
    });
  } catch (err) {
    console.warn('Remote Config init warning:', err);
  }
}

// Initialize Firebase AI Logic service (GoogleAIBackend)
export const ai = getAI(app, { backend: new GoogleAIBackend() });

export interface HybridModels {
  localOnly: GenerativeModel;
  preferLocal: GenerativeModel;
  cloudOnly: GenerativeModel;
}

export function getModels(
  aiService: AIInstance = ai,
  cloudModel: string = 'gemini-3.5-flash-lite'
): HybridModels {
  const localOnly = getGenerativeModel(aiService, {
    mode: InferenceMode.ONLY_ON_DEVICE,
  });

  const preferLocal = getGenerativeModel(aiService, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    inCloudParams: {
      model: cloudModel,
    },
  });

  const cloudOnly = getGenerativeModel(aiService, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: {
      model: cloudModel,
    },
  });

  return { localOnly, preferLocal, cloudOnly };
}

// Nano status helper
export type NanoStatus = 'available' | 'downloadable' | 'downloading' | 'unavailable';

export async function getNanoStatus(): Promise<NanoStatus> {
  try {
    if (typeof window !== 'undefined') {
      const win = window as any;
      // Chrome 139+ LanguageModel Prompt API
      if (win.LanguageModel && typeof win.LanguageModel.availability === 'function') {
        const avail = await win.LanguageModel.availability();
        if (avail === 'readily' || avail === 'available') return 'available';
        if (avail === 'after-download' || avail === 'downloadable') return 'downloadable';
        if (avail === 'downloading') return 'downloading';
        return 'unavailable';
      }
      // Chrome window.ai Prompt API
      if (win.ai?.languageModel) {
        if (typeof win.ai.languageModel.availability === 'function') {
          const avail = await win.ai.languageModel.availability();
          if (avail === 'readily' || avail === 'available') return 'available';
          if (avail === 'after-download' || avail === 'downloadable') return 'downloadable';
          if (avail === 'downloading') return 'downloading';
          return 'unavailable';
        }
        if (typeof win.ai.languageModel.capabilities === 'function') {
          const caps = await win.ai.languageModel.capabilities();
          if (caps.available === 'readily') return 'available';
          if (caps.available === 'after-download') return 'downloadable';
          return 'unavailable';
        }
      }
    }
    return 'unavailable';
  } catch {
    return 'unavailable';
  }
}

// useAuth Hook
export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const signIn = async () => {
    const provider = new GoogleAuthProvider();
    return signInWithPopup(auth, provider);
  };

  const signOutUser = async () => {
    return signOut(auth);
  };

  return { user, loading, signIn, signOut: signOutUser };
}

export {
  InferenceMode,
  InferenceSource,
  GoogleAIBackend,
  getGenerativeModel,
  type GenerativeModel,
  type User,
};
