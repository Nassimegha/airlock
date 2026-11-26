import { useState } from 'react';
import { Check, Copy, ShieldCheck } from 'lucide-react';
import type { PrivacyReceipt } from '@airlock/core';
import { FOCUS_RING } from '../a11y';
import { Icon } from './Icon';
import { Chip } from './Chip';

function middleTruncate(hash: string): string {
  const clean = hash.trim().toLowerCase();
  return clean.length > 20 ? `${clean.slice(0, 10)}…${clean.slice(-6)}` : clean;
}

/**
 * Verifiable privacy receipt: entity counts, route, latency, PII sent = 0 and the SHA-256
 * of exactly what left the device, with copy + Verify. Carries counts and hashes only,
 * never text (HARD RULE).
 */
export function ReceiptCard({
  receipt,
  verifyHref,
}: {
  receipt: PrivacyReceipt;
  verifyHref?: string;
}) {
  const [copied, setCopied] = useState(false);
  const entries = Object.entries(receipt.entityCounts).filter(([, n]) => n > 0);
  const total = entries.reduce((sum, [, n]) => sum + n, 0);

  const copyHash = async () => {
    try {
      await navigator.clipboard.writeText(receipt.payloadSha256.trim().toLowerCase());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article aria-label="Privacy receipt" className="rounded-card border border-inkwell/10 bg-paper-elev p-4 shadow-card">
      <div className="flex items-center gap-2">
        <Icon icon={ShieldCheck} size="sm" className="text-local" />
        <h3 className="text-sm font-semibold text-inkwell">Privacy receipt</h3>
        <span className="ml-auto">
          <Chip tone={receipt.route === 'local' ? 'local' : 'cloud'}>
            {receipt.route === 'local' ? 'On-device' : 'Cloud, sealed'}
          </Chip>
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-input bg-paper px-2 py-2">
          <dt className="text-[11px] text-inkwell-faint">Protected</dt>
          <dd className="font-mono text-lg font-semibold tabular-nums text-inkwell">{total}</dd>
        </div>
        <div className="rounded-input bg-paper px-2 py-2">
          <dt className="text-[11px] text-inkwell-faint">PII sent</dt>
          <dd className="font-mono text-lg font-semibold tabular-nums text-local">0</dd>
        </div>
        <div className="rounded-input bg-paper px-2 py-2">
          <dt className="text-[11px] text-inkwell-faint">Latency</dt>
          <dd className="font-mono text-lg font-semibold tabular-nums text-inkwell">
            {(receipt.latencyMs / 1000).toFixed(1)}s
          </dd>
        </div>
      </dl>
      {entries.length > 0 ? (
        <p className="mt-3 text-xs leading-relaxed text-inkwell-soft">
          {entries.map(([type, n]) => `${n} ${type.toLowerCase().replace(/_/g, ' ')}${n > 1 ? 's' : ''}`).join(' · ')}
        </p>
      ) : (
        <p className="mt-3 text-xs text-inkwell-soft">No sensitive items were found in this request.</p>
      )}
      <div className="mt-3 flex items-center gap-2 border-t border-inkwell/10 pt-3">
        <code title={receipt.payloadSha256} className="mono-tabular min-w-0 flex-1 truncate text-inkwell-soft">
          {middleTruncate(receipt.payloadSha256)}
        </code>
        <button
          type="button"
          onClick={() => void copyHash()}
          className={`inline-flex min-h-touch min-w-touch items-center justify-center rounded-lg px-2 text-xs font-medium text-inkwell-soft transition duration-fast ease-airlock hover:bg-paper hover:text-inkwell ${FOCUS_RING}`}
          aria-live="polite"
        >
          <Icon icon={copied ? Check : Copy} size="xs" />
          <span className="ml-1">{copied ? 'Copied' : 'Copy'}</span>
        </button>
        {verifyHref ? (
          <a
            href={verifyHref}
            className={`inline-flex min-h-touch items-center rounded-lg px-2 text-xs font-medium text-cloud underline-offset-2 hover:underline ${FOCUS_RING}`}
          >
            Verify
          </a>
        ) : null}
      </div>
    </article>
  );
}
