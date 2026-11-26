// Bento cards below the three zones: privacy score, routing, receipt, Try-to-break-it and
// protection level. The grid collapses 3 -> 2 -> 1 columns at 1024 / 640 px; cards in one row
// keep equal height. Every card carries counts and words only, never sensitive text.
import type { ReactNode } from 'react';
import { Bug, Cloud, Cpu, Inbox, OctagonX, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { PrivacyReceipt, ProtectionLevel, RouteDecision, SealMode } from '@airlock/core';
import type { NanoStatus } from '@airlock/core/firebase';
import { Button, Chip, EmptyState, FOCUS_RING, Icon, ReceiptCard, ScoreRing } from '@airlock/ui';

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="flex h-full flex-col rounded-card border border-inkwell/10 bg-paper-elev p-4 shadow-card">
      <h3 className="eyebrow text-inkwell-soft">{title}</h3>
      <div className="mt-3 flex flex-1 flex-col">{children}</div>
    </article>
  );
}

export function ScoreCard({
  ring,
  foundLine,
  riskLine,
  threshold,
  onThreshold,
  blocked,
  blockMessage,
}: {
  /** The score the ring shows (sealed payload once masked, live text before that). */
  ring: { score: number; atRisk: string[] };
  foundLine: string;
  riskLine: string;
  threshold: number;
  onThreshold: (n: number) => void;
  blocked: boolean;
  blockMessage: string | null;
}) {
  return (
    <Card title="Privacy score">
      <div className="flex items-center gap-4">
        <ScoreRing score={ring.score} />
        <div className="min-w-0 text-[13px] leading-relaxed">
          <p className="text-inkwell">{foundLine}</p>
          <p className="mt-1 text-inkwell-soft">{riskLine}</p>
        </div>
      </div>
      <div className="mt-4">
        <label htmlFor="score-threshold" className="flex items-baseline justify-between text-[13px] font-medium text-inkwell">
          Block sending below
          <output htmlFor="score-threshold" className="mono-tabular text-sm font-semibold">
            {threshold}
          </output>
        </label>
        <input
          id="score-threshold"
          type="range"
          min={0}
          max={100}
          step={5}
          value={threshold}
          onChange={(e) => onThreshold(Number(e.target.value))}
          className={`mt-1 w-full accent-[#0E9F6E] ${FOCUS_RING}`}
          aria-valuetext={`${threshold} out of 100`}
        />
      </div>
      {blocked && blockMessage && (
        <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[13px] text-inkwell">
          {blockMessage}
        </p>
      )}
    </Card>
  );
}

const ROUTE_CHIP = {
  local: { tone: 'local', icon: Cpu, label: 'On-device' },
  cloud: { tone: 'cloud', icon: Cloud, label: 'Cloud, sealed' },
  outbox: { tone: 'warn', icon: Inbox, label: 'Queued (sealed)' },
  blocked: { tone: 'danger', icon: ShieldAlert, label: 'Blocked' },
} as const;

export function RouteCard({
  decision,
  latencyMs,
}: {
  decision: RouteDecision | null;
  latencyMs: number | null;
}) {
  const chip = decision ? ROUTE_CHIP[decision.route] : null;
  return (
    <Card title="Routing">
      {decision && chip ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={chip.tone} icon={chip.icon}>
              {chip.label}
              {decision.fallback ? ' (fallback)' : ''}
            </Chip>
            {latencyMs !== null && (
              <span className="mono-tabular ml-auto text-inkwell-soft">{(latencyMs / 1000).toFixed(1)}s</span>
            )}
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-inkwell">{decision.reason}</p>
          <p className="mono-tabular mt-1 truncate text-inkwell-faint" title={decision.model}>
            {decision.model}
          </p>
        </>
      ) : (
        <p className="text-[13px] leading-relaxed text-inkwell-soft">
          No request yet. Seal your text and press Send: the router picks on-device or cloud and tells you why.
        </p>
      )}
    </Card>
  );
}

export function ReceiptWrap({ receipt }: { receipt: PrivacyReceipt | null }) {
  if (!receipt) {
    return (
      <Card title="Privacy receipt">
        <div className="flex flex-1 flex-col justify-center">
          <EmptyState
            title="No receipt yet"
            body="Each send writes a verifiable receipt with counts and a hash, never text."
            action={<span className="text-xs text-inkwell-faint">Seal and send to get your first receipt.</span>}
          />
        </div>
      </Card>
    );
  }
  return <ReceiptCard receipt={receipt} verifyHref={`/verify?hash=${encodeURIComponent(receipt.payloadSha256)}`} />;
}

export type TryBreakStatus = 'idle' | 'working' | 'done' | 'error' | 'blocked';

export function TryBreakCard({
  status,
  answer,
  error,
  canRun,
  onRun,
}: {
  status: TryBreakStatus;
  answer?: string;
  error?: string;
  canRun: boolean;
  onRun: () => void;
}) {
  return (
    <Card title="Try to break it">
      <p className="text-[13px] leading-relaxed text-inkwell-soft">
        Ask the cloud who this person is, using only the sealed text. Live proof, not a promise.
      </p>
      <div className="mt-3">
        <Button variant="ghost" loading={status === 'working'} disabled={!canRun || status === 'working'} onClick={onRun} icon={<Icon icon={Bug} size="sm" />}>
          {status === 'working' ? 'Asking the cloud…' : 'Try to break it'}
        </Button>
        {!canRun && status === 'idle' && (
          <p className="mt-2 text-xs text-inkwell-faint">Seal a message first, then challenge the cloud.</p>
        )}
      </div>
      {status === 'done' && answer !== undefined && (
        <figure className="mt-3 flex-1 rounded-input bg-paper p-3">
          <blockquote className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-inkwell">
            {answer || 'The cloud gave an empty answer.'}
          </blockquote>
          <figcaption className="mt-2 text-xs text-inkwell-faint">
            This is the cloud model&apos;s real answer to the sealed text.
          </figcaption>
        </figure>
      )}
      {status === 'error' && (
        <div role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[13px] text-inkwell">
          <p className="flex items-start gap-2">
            <Icon icon={OctagonX} size="sm" className="mt-0.5 shrink-0 text-danger" />
            <span>{error ?? 'The challenge failed. Nothing was revealed.'}</span>
          </p>
          <div className="mt-2">
            <Button variant="ghost" onClick={onRun}>
              Try again
            </Button>
          </div>
        </div>
      )}
      {status === 'blocked' && (
        <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[13px] text-inkwell">
          {error ?? 'The challenge was blocked: the probe still contained personal data.'}
        </p>
      )}
    </Card>
  );
}

export function ProtectionCard({
  level,
  nano,
  sealMode,
  downloadPct,
  onDownloadNano,
}: {
  level: ProtectionLevel;
  nano: NanoStatus | 'checking';
  sealMode: SealMode;
  /** Download progress 0-100 while Nano downloads, null otherwise. */
  downloadPct: number | null;
  onDownloadNano: () => void;
}) {
  const full = level === 'full';
  return (
    <Card title="Protection">
      <div>
        {full ? (
          <Chip tone="local" icon={ShieldCheck}>
            Full protection
          </Chip>
        ) : (
          <Chip tone="warn" icon={ShieldAlert}>
            Basic protection
          </Chip>
        )}
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-inkwell">
        {full
          ? 'The on-device model reads your text and finds names, health data and more, on top of the rules.'
          : 'Rules mask IDs, phones, emails, cards and known names on this device. Review the sealed text before sending.'}
      </p>
      <p className="mt-1 text-[13px] text-inkwell-soft">
        Sealing with {sealMode === 'fakes' ? 'realistic stand-ins' : 'opaque tokens'}. Originals never leave this device.
      </p>
      <div className="mt-auto pt-3 text-[13px]">
        {nano === 'checking' && <p className="text-inkwell-soft">Checking for the on-device model…</p>}
        {nano === 'available' && <p className="text-inkwell-soft">The on-device model is ready on this device.</p>}
        {nano === 'downloading' || downloadPct !== null ? (
          <p className="text-inkwell-soft">
            Downloading the on-device model{downloadPct !== null ? `… ${downloadPct}%` : '…'}
          </p>
        ) : null}
        {nano === 'downloadable' && downloadPct === null && (
          <p>
            <Button variant="ghost" onClick={onDownloadNano}>
              Download the on-device model
            </Button>
          </p>
        )}
        {nano === 'unavailable' && (
          <p className="text-inkwell-soft">
            This browser has no on-device model. Rules still protect you; nothing raw ever leaves.
          </p>
        )}
      </div>
    </Card>
  );
}
