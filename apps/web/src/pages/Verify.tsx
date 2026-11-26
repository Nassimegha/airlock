// /verify: paste a sealed payload, recompute its SHA-256 and compare with a receipt hash.
// The verdict is an icon plus words, never color alone. Only hashes are compared here.
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { OctagonX, ShieldCheck } from 'lucide-react';
import { verifyReceipt } from '@airlock/core';
import { Button, FOCUS_RING, Icon } from '@airlock/ui';

type Verdict = { match: boolean } | null;

export default function Verify() {
  const [params] = useSearchParams();
  const [hash, setHash] = useState(() => params.get('hash') ?? '');
  const [payload, setPayload] = useState('');
  const [verdict, setVerdict] = useState<Verdict>(null);
  const [checking, setChecking] = useState(false);

  const check = async () => {
    setChecking(true);
    try {
      setVerdict({ match: await verifyReceipt(payload, hash) });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-paper text-inkwell">
      <div className="aurora-layer" aria-hidden="true" />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-6">
        <p className="eyebrow text-inkwell-faint">Privacy receipt</p>
        <h1 className="font-display mt-2 text-display-page">Verify what left the device</h1>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-inkwell-soft">
          Paste the sealed payload from the app and the hash from its receipt. This page re-hashes the payload on your
          device and tells you whether they match.
        </p>

        <div className="mt-6 space-y-4">
          <div>
            <label htmlFor="verify-hash" className="text-[13px] font-medium text-inkwell">
              Receipt hash (SHA-256)
            </label>
            <input
              id="verify-hash"
              value={hash}
              onChange={(e) => {
                setHash(e.target.value);
                setVerdict(null);
              }}
              placeholder="Paste the 64-character hash"
              spellCheck={false}
              className={`mono-tabular mt-1.5 w-full rounded-input border border-inkwell/15 bg-paper-elev px-3 py-2.5 text-inkwell placeholder:text-inkwell-faint ${FOCUS_RING}`}
            />
          </div>
          <div>
            <label htmlFor="verify-payload" className="text-[13px] font-medium text-inkwell">
              Sealed payload
            </label>
            <textarea
              id="verify-payload"
              value={payload}
              onChange={(e) => {
                setPayload(e.target.value);
                setVerdict(null);
              }}
              placeholder="Paste the exact sealed text that was sent"
              spellCheck={false}
              rows={8}
              className={`mono-tabular mt-1.5 block w-full resize-y rounded-input border border-inkwell/15 bg-paper-elev px-3 py-2.5 leading-relaxed text-inkwell placeholder:text-inkwell-faint ${FOCUS_RING}`}
            />
          </div>
          <Button loading={checking} disabled={!hash.trim() || !payload.trim() || checking} onClick={() => void check()}>
            {checking ? 'Checking…' : 'Check the hash'}
          </Button>

          {verdict && (
            <div
              role={verdict.match ? 'status' : 'alert'}
              className={`flex items-start gap-3 rounded-card border p-4 ${
                verdict.match ? 'border-local/30 bg-local-soft' : 'border-danger/30 bg-danger/10'
              }`}
            >
              <Icon icon={verdict.match ? ShieldCheck : OctagonX} size="md" className={verdict.match ? 'text-local' : 'text-danger'} />
              <div>
                <p className="text-[15px] font-semibold text-inkwell">
                  {verdict.match ? 'Hash matches.' : 'Hash does not match.'}
                </p>
                <p className="mt-0.5 text-sm leading-relaxed text-inkwell-soft">
                  {verdict.match
                    ? 'This is exactly what left the device.'
                    : 'This text is not what left the device. Check for missing or extra characters.'}
                </p>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
