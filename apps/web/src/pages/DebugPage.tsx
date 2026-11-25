import { useState, useEffect } from 'react';
import { ai, getModels, getNanoStatus, type NanoStatus, type GenerativeModel } from '@airlock/core/firebase';
import { useAuth } from '@airlock/core/auth';
import { ShieldCheck, Cpu, Cloud, Sparkles, AlertCircle, CheckCircle2, Loader2, LogIn, LogOut } from 'lucide-react';

interface TestResult {
  modelName: string;
  text?: string;
  source?: string;
  latencyMs?: number;
  status: 'idle' | 'loading' | 'success' | 'error';
  error?: string;
}

export default function DebugPage() {
  const { user, signIn, signOut } = useAuth();
  const [nanoStatus, setNanoStatus] = useState<NanoStatus | 'checking'>('checking');
  const [results, setResults] = useState<Record<string, TestResult>>({
    localOnly: { modelName: 'localOnly (ONLY_ON_DEVICE)', status: 'idle' },
    preferLocal: { modelName: 'preferLocal (PREFER_ON_DEVICE)', status: 'idle' },
    cloudOnly: { modelName: 'cloudOnly (ONLY_IN_CLOUD)', status: 'idle' },
  });

  useEffect(() => {
    getNanoStatus().then((status) => {
      setNanoStatus(status);
    });
  }, []);

  const runTest = async (key: 'localOnly' | 'preferLocal' | 'cloudOnly') => {
    setResults((prev) => ({
      ...prev,
      [key]: { ...prev[key], status: 'loading', error: undefined },
    }));

    const startTime = performance.now();
    try {
      const models = getModels(ai);
      const model: GenerativeModel = models[key];

      const res = await model.generateContent('Say hello in 5 words');
      const latencyMs = Math.round(performance.now() - startTime);
      const text = res.response.text();
      const source = res.response.inferenceSource || (key === 'cloudOnly' ? 'in_cloud' : 'on_device');

      setResults((prev) => ({
        ...prev,
        [key]: {
          ...prev[key],
          status: 'success',
          text,
          source,
          latencyMs,
        },
      }));
    } catch (err: any) {
      const latencyMs = Math.round(performance.now() - startTime);
      setResults((prev) => ({
        ...prev,
        [key]: {
          ...prev[key],
          status: 'error',
          latencyMs,
          error: err?.message || String(err),
        },
      }));
    }
  };

  // /debug?autorun=1 runs the three tests one after another (handy for quick checks).
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('autorun')) return;
    (async () => {
      await runTest('localOnly');
      await runTest('preferLocal');
      await runTest('cloudOnly');
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getNanoBadgeColor = () => {
    switch (nanoStatus) {
      case 'available':
        return 'bg-emerald-950 text-emerald-400 border-emerald-800';
      case 'downloadable':
      case 'downloading':
        return 'bg-amber-950 text-amber-400 border-amber-800';
      default:
        return 'bg-slate-800 text-slate-400 border-slate-700';
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4">
      <div className="border-b border-slate-800 pb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
            Firebase AI Logic Hybrid Debug
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Validate on-device Gemini Nano, cloud inference, and App Check integration.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg text-xs">
              <span className="text-slate-300">{user.email}</span>
              <button
                onClick={() => signOut()}
                className="text-slate-400 hover:text-red-400 transition"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => signIn()}
              className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-lg text-xs text-slate-200 transition"
            >
              <LogIn className="w-4 h-4" />
              <span>Google Sign-in</span>
            </button>
          )}

          <div className={`px-3 py-1 rounded-full text-xs border flex items-center gap-1.5 ${getNanoBadgeColor()}`}>
            <Cpu className="w-3.5 h-3.5" />
            <span>Nano: <strong>{nanoStatus}</strong></span>
          </div>
        </div>
      </div>

      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-cyan-400" />
          <span>App Check & Gemini Nano Diagnostic</span>
        </h2>
        <div className="text-xs text-slate-400 space-y-1">
          <p>• In dev mode, open DevTools Console to copy your <strong>App Check debug token</strong> and register it in Firebase Console.</p>
          <p>• To test <code>localOnly</code>, ensure Gemini Nano is enabled via <code>chrome://flags</code>.</p>
        </div>
      </div>

      {/* 3 Model Buttons and Result Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* localOnly */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-emerald-400 font-medium text-sm">
              <Cpu className="w-4 h-4" />
              <span>1. localOnly</span>
            </div>
            <p className="text-xs text-slate-400">
              <code>InferenceMode.ONLY_ON_DEVICE</code>
              <br />
              Runs strictly on-device with Gemini Nano.
            </p>
          </div>

          <div className="space-y-3 flex-1 flex flex-col justify-end">
            <ResultBox result={results.localOnly} />

            <button
              onClick={() => runTest('localOnly')}
              disabled={results.localOnly.status === 'loading'}
              className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium rounded-lg text-xs transition flex items-center justify-center gap-2"
            >
              {results.localOnly.status === 'loading' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Inferring on-device...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Test localOnly</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* preferLocal */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-cyan-400 font-medium text-sm">
              <Sparkles className="w-4 h-4" />
              <span>2. preferLocal</span>
            </div>
            <p className="text-xs text-slate-400">
              <code>InferenceMode.PREFER_ON_DEVICE</code>
              <br />
              Runs on-device if available, else falls back to cloud.
            </p>
          </div>

          <div className="space-y-3 flex-1 flex flex-col justify-end">
            <ResultBox result={results.preferLocal} />

            <button
              onClick={() => runTest('preferLocal')}
              disabled={results.preferLocal.status === 'loading'}
              className="w-full py-2 px-3 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-medium rounded-lg text-xs transition flex items-center justify-center gap-2"
            >
              {results.preferLocal.status === 'loading' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Inferring hybrid...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Test preferLocal</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* cloudOnly */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-blue-400 font-medium text-sm">
              <Cloud className="w-4 h-4" />
              <span>3. cloudOnly</span>
            </div>
            <p className="text-xs text-slate-400">
              <code>InferenceMode.ONLY_IN_CLOUD</code>
              <br />
              Runs in Google Cloud via Gemini Developer API.
            </p>
          </div>

          <div className="space-y-3 flex-1 flex flex-col justify-end">
            <ResultBox result={results.cloudOnly} />

            <button
              onClick={() => runTest('cloudOnly')}
              disabled={results.cloudOnly.status === 'loading'}
              className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium rounded-lg text-xs transition flex items-center justify-center gap-2"
            >
              {results.cloudOnly.status === 'loading' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Inferring cloud...</span>
                </>
              ) : (
                <>
                  <Cloud className="w-3.5 h-3.5" />
                  <span>Test cloudOnly</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ResultBox({ result }: { result: TestResult }) {
  if (result.status === 'idle') {
    return (
      <div className="p-3 bg-slate-950/60 border border-slate-800/80 rounded-lg text-xs text-slate-500 italic min-h-[90px] flex items-center justify-center">
        Ready to test prompt
      </div>
    );
  }

  if (result.status === 'loading') {
    return (
      <div className="p-3 bg-slate-950/60 border border-slate-800/80 rounded-lg text-xs text-slate-400 min-h-[90px] flex flex-col items-center justify-center gap-2">
        <Loader2 className="w-5 h-5 text-cyan-400 animate-spin" />
        <span>Sending "Say hello in 5 words"...</span>
      </div>
    );
  }

  if (result.status === 'error') {
    return (
      <div className="p-3 bg-red-950/40 border border-red-900/50 rounded-lg text-xs space-y-1.5 min-h-[90px]">
        <div className="flex items-center gap-1.5 text-red-400 font-semibold">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
          <span>Error ({result.latencyMs}ms)</span>
        </div>
        <p className="text-red-300/80 break-words font-mono text-[11px] leading-tight line-clamp-3">
          {result.error}
        </p>
      </div>
    );
  }

  return (
    <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg text-xs space-y-2 min-h-[90px]">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1 text-emerald-400 font-semibold text-[11px]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Success</span>
        </span>
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800 font-mono">
          {result.source === 'on_device' ? '🔒 on_device' : '☁️ in_cloud'} · {result.latencyMs}ms
        </span>
      </div>
      <p className="text-slate-200 font-medium text-xs italic">
        "{result.text}"
      </p>
    </div>
  );
}
