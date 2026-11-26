import { CheckCircle2, ShieldAlert } from 'lucide-react';
import type { RunOutput } from '@airlock/core';
import { Icon, Tokenized } from '@airlock/ui';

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
    <div id={id} className="mt-3 space-y-3 rounded-input border border-inkwell/10 bg-paper p-3">
      <p className="text-xs leading-5 text-inkwell-soft">
        {local
          ? 'This request ran on-device, so nothing was sent. Below is what the cloud would have received.'
          : 'The exact request sent to cloud Gemini. Real values never leave this device.'}
      </p>
      <div
        className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs leading-5 ${
          output.leak.ok ? 'border-local/30 bg-local-soft text-inkwell' : 'border-danger/30 bg-danger/10 text-danger'
        }`}
      >
        <Icon icon={output.leak.ok ? CheckCircle2 : ShieldAlert} size="sm" className="mt-0.5 shrink-0" />
        <div>
          {output.leak.ok
            ? 'Leak check passed: no original value and no ID, phone, email, card or bank pattern in the payload.'
            : `Leak check failed (${output.leak.findings.length} finding${output.leak.findings.length > 1 ? 's' : ''}). Nothing was sent.`}
          {output.remediated > 0 && (
            <div className="mt-1 text-inkwell-soft">
              {output.remediated} leftover value{output.remediated > 1 ? 's were' : ' was'} caught and masked by the final check.
            </div>
          )}
        </div>
      </div>
      <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-inkwell-faint">SHA-256</dt>
        <dd className="break-all font-mono text-[11px] text-inkwell-soft">{sha ?? 'n/a'}</dd>
        <dt className="text-inkwell-faint">Size</dt>
        <dd className="text-inkwell-soft">{output.payload.length} characters</dd>
      </dl>
      <pre className="overflow-x-auto rounded-lg border border-inkwell/10 bg-paper-elev p-2.5 font-mono text-[11px] leading-relaxed text-inkwell-soft">
        {JSON.stringify(request, null, 2)}
      </pre>
      <div>
        <div className="mb-1.5 text-xs font-medium text-inkwell-soft">Payload</div>
        <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-inkwell/10 bg-paper-elev p-2.5 font-mono text-[11.5px] leading-relaxed text-inkwell">
          <Tokenized text={output.payload} />
        </pre>
      </div>
      <p className="text-[11px] leading-4 text-inkwell-faint">
        A privacy receipt keeps only this hash, the entity counts and the timing, never the text.
      </p>
    </div>
  );
}
