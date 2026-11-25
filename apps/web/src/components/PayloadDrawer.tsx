import { useEffect, useRef } from 'react';
import { CheckCircle2, ShieldAlert, X } from 'lucide-react';
import type { RunOutput } from '@airlock/core';
import { Tokenized } from '@airlock/ui';

/** Slide-over showing the exact request that leaves (or would leave) the device. */
export default function PayloadDrawer({ output, onClose }: { output: RunOutput; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const local = output.decision.route === 'local';
  const grounded = output.cloud ? !!output.cloud.grounded : !!output.decision.grounding;
  const request = {
    model: output.decision.model,
    mode: local ? 'not sent (answered on-device)' : 'ONLY_IN_CLOUD',
    tools: grounded ? [{ googleSearch: {} }] : [],
    contents: [{ role: 'user', parts: [{ text: '<payload below>' }] }],
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="payload-title">
      <button type="button" className="absolute inset-0 bg-black/50" aria-label="Close" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-xl animate-slide-in flex-col border-l border-ink-700 bg-ink-900">
        <div className="flex items-start gap-3 border-b border-ink-800 px-5 py-4">
          <div>
            <h2 id="payload-title" className="font-semibold text-ink-100">
              What Google saw
            </h2>
            <p className="mt-0.5 text-[13px] text-ink-400">
              {local
                ? 'This request ran on-device, so nothing was sent. Below is what the cloud would have received.'
                : 'The exact request sent to cloud Gemini. Real values never leave this device.'}
            </p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} className="btn-ghost ml-auto h-8 w-8 p-0" aria-label="Close panel">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <div
            className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[13px] ${
              output.leak.ok ? 'border-seal/30 bg-seal-deep text-seal' : 'border-alert/40 bg-alert-dim text-alert'
            }`}
          >
            {output.leak.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />}
            <div>
              {output.leak.ok
                ? 'Leak check passed: no original value and no ID, phone, email, card or bank pattern in the payload.'
                : `Leak check failed (${output.leak.findings.length} finding${output.leak.findings.length > 1 ? 's' : ''}). Nothing was sent.`}
              {output.remediated > 0 && (
                <div className="mt-1 text-ink-300">
                  {output.remediated} leftover value{output.remediated > 1 ? 's were' : ' was'} caught and masked by the final check.
                </div>
              )}
            </div>
          </div>
          <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1.5 text-[13px]">
            <dt className="text-ink-500">SHA-256</dt>
            <dd className="break-all font-mono text-[11.5px] text-ink-300">{output.receipt?.payloadSha256 ?? output.outboxItem?.payloadSha256 ?? 'n/a'}</dd>
            <dt className="text-ink-500">Size</dt>
            <dd className="text-ink-300">{output.payload.length} characters</dd>
          </dl>
          <pre className="overflow-x-auto rounded-xl border border-ink-800 bg-ink-950 p-4 font-mono text-[12px] leading-relaxed text-ink-300">
            {JSON.stringify(request, null, 2)}
          </pre>
          <div>
            <div className="mb-1.5 text-xs font-medium text-ink-400">Payload</div>
            <pre className="whitespace-pre-wrap break-words rounded-xl border border-ink-800 bg-ink-950 p-4 font-mono text-[12px] leading-relaxed text-ink-200">
              <Tokenized text={output.payload} />
            </pre>
          </div>
          <p className="text-xs text-ink-500">
            The privacy receipt stores only this hash, entity counts and timing. You can re-hash the payload to prove what was sent.
          </p>
        </div>
      </aside>
    </div>
  );
}
