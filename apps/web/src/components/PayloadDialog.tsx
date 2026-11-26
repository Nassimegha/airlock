// "What the AI saw": the exact sealed request that leaves (or would leave) the device.
// Payload and hash are sealed-only, so showing and copying them is safe by construction.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Copy, ShieldAlert } from 'lucide-react';
import type { RunOutput } from '@airlock/core';
import { Dialog, FOCUS_RING, Icon } from '@airlock/ui';

export function PayloadDialog({ open, onClose, output }: { open: boolean; onClose: () => void; output: RunOutput }) {
  const [copied, setCopied] = useState<'hash' | 'payload' | null>(null);
  const local = output.decision.route === 'local';
  const hash = output.receipt?.payloadSha256 ?? output.outboxItem?.payloadSha256 ?? '';

  const copy = async (kind: 'hash' | 'payload') => {
    try {
      await navigator.clipboard.writeText(kind === 'hash' ? hash : output.payload);
      setCopied(kind);
      window.setTimeout(() => setCopied((c) => (c === kind ? null : c)), 2000);
    } catch {
      setCopied(null);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="What the AI saw"
      description={
        local
          ? 'This request ran on-device, so nothing was sent. Below is what the cloud would have received.'
          : 'The exact request sent to the cloud model. Real values never leave this device.'
      }
    >
      <div
        className={`flex items-start gap-2 rounded-input border px-3 py-2.5 text-[13px] ${
          output.leak.ok ? 'border-local/30 bg-local-soft text-inkwell' : 'border-danger/30 bg-danger/10 text-inkwell'
        }`}
      >
        <Icon icon={output.leak.ok ? CheckCircle2 : ShieldAlert} size="sm" className="mt-0.5 shrink-0" />
        <span>
          {output.leak.ok
            ? 'Leak check passed: no original value and no ID, phone, email, card or bank pattern in the payload.'
            : `Leak check failed (${output.leak.findings.length} finding${output.leak.findings.length === 1 ? '' : 's'}). Nothing was sent.`}
          {output.remediated > 0 && (
            <span className="mt-1 block">
              {output.remediated} leftover value{output.remediated === 1 ? ' was' : 's were'} caught and sealed by the
              final check.
            </span>
          )}
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-[auto,1fr] items-center gap-x-4 gap-y-2 text-[13px]">
        <dt className="text-inkwell-faint">SHA-256</dt>
        <dd className="flex min-w-0 items-center gap-2">
          <code className="mono-tabular min-w-0 flex-1 truncate text-inkwell-soft" title={hash}>
            {hash}
          </code>
          <button
            type="button"
            onClick={() => void copy('hash')}
            className={`inline-flex min-h-touch shrink-0 items-center rounded-lg px-2 text-xs font-medium text-inkwell-soft transition duration-fast ease-airlock hover:bg-paper hover:text-inkwell ${FOCUS_RING}`}
          >
            <Icon icon={Copy} size="xs" />
            <span className="ml-1">{copied === 'hash' ? 'Copied' : 'Copy'}</span>
          </button>
        </dd>
        <dt className="text-inkwell-faint">Size</dt>
        <dd className="text-inkwell">{output.payload.length} characters</dd>
      </dl>

      <div className="mt-3 flex items-center justify-between">
        <span className="text-xs font-medium text-inkwell-soft">Sealed payload</span>
        <button
          type="button"
          onClick={() => void copy('payload')}
          className={`inline-flex min-h-touch items-center rounded-lg px-2 text-xs font-medium text-inkwell-soft transition duration-fast ease-airlock hover:bg-paper hover:text-inkwell ${FOCUS_RING}`}
        >
          <Icon icon={Copy} size="xs" />
          <span className="ml-1">{copied === 'payload' ? 'Copied' : 'Copy payload'}</span>
        </button>
      </div>
      <pre className="mono-tabular mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-input border border-inkwell/10 bg-paper p-3 text-inkwell">
        {output.payload}
      </pre>
      <p className="mt-3 text-xs leading-relaxed text-inkwell-soft">
        The privacy receipt stores only this hash, entity counts and timing.{' '}
        {hash && (
          <Link
            to={`/verify?hash=${encodeURIComponent(hash)}`}
            className={`font-medium text-cloud underline-offset-2 hover:underline ${FOCUS_RING} rounded`}
          >
            Verify it
          </Link>
        )}{' '}
        by re-hashing the payload.
      </p>
    </Dialog>
  );
}
