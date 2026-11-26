import { CheckCircle2, ShieldAlert } from 'lucide-react';
import type { RunOutput } from '@airlock/core';
import { Tokenized } from '@airlock/ui';

/** "What Google saw": the exact request that left (or would have left) the device, inline for a narrow panel. */
export function PayloadDetails({ id, output }: { id: string; output: RunOutput }) {
  const local = output.decision.route === 'local';
  const grounded = output.cloud ? !!output.cloud.grounded : !!output.decision.grounding;
  const sha = output.receipt?.payloadSha256 ?? output.outboxItem?.payloadSha256;
  const request = {
    model: output.decision.model,
    mode: local ? 'not sent (answered on-device)' : 'ONLY_IN_CLOUD',
    tools: grounded ? [{ googleSearch: {} }] : [],
    contents: [{ role: 'user', parts: [{ text: '<payload below>' }] }],
  };

  return (
    <div id={id} className="mt-3 space-y-3 rounded-xl border border-ink-800 bg-ink-950 p-3">
      <p className="text-xs leading-5 text-ink-400">
        {local
          ? 'This request ran on-device, so nothing was sent. Below is what the cloud would have received.'
          : 'The exact request sent to cloud Gemini. Real values never leave this device.'}
      </p>
      <div
        className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs leading-5 ${
          output.leak.ok ? 'border-seal/30 bg-seal-deep text-seal' : 'border-alert/40 bg-alert-dim text-alert'
        }`}
      >
        {output.leak.ok ? (
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        ) : (
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        )}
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
      <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-ink-500">SHA-256</dt>
        <dd className="break-all font-mono text-[11px] text-ink-300">{sha ?? 'n/a'}</dd>
        <dt className="text-ink-500">Size</dt>
        <dd className="text-ink-300">{output.payload.length} characters</dd>
      </dl>
      <pre className="overflow-x-auto rounded-lg border border-ink-800 bg-ink-900 p-2.5 font-mono text-[11px] leading-relaxed text-ink-300">
        {JSON.stringify(request, null, 2)}
      </pre>
      <div>
        <div className="mb-1.5 text-xs font-medium text-ink-400">Payload</div>
        <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-ink-800 bg-ink-900 p-2.5 font-mono text-[11.5px] leading-relaxed text-ink-200">
          <Tokenized text={output.payload} />
        </pre>
      </div>
      <p className="text-[11px] leading-4 text-ink-500">
        A privacy receipt keeps only this hash, the entity counts and the timing, never the text.
      </p>
    </div>
  );
}
