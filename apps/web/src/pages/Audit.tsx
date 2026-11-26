import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Cpu, Layers, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Button, Chip, EmptyState, FOCUS_RING, Icon, Skeleton } from '@airlock/ui';
import { receiptDate, seedDemoReceipts } from '@airlock/core/firestore';
import type { Route } from '@airlock/core';
import { useSession } from '../lib/session';
import { useReceipts, type ReceiptRow } from '../lib/hooks';
import KpiTile from '../components/KpiTile';
import SignInGate from '../components/SignInGate';

export default function Audit() {
  return (
    <SignInGate title="Compliance dashboard" why="Sign in with Google to see your team’s privacy receipts. Receipts hold counts and a hash, never text.">
      <AuditContainer />
    </SignInGate>
  );
}

function AuditContainer() {
  const { teamId, user } = useSession();
  const { receipts, loading } = useReceipts(teamId);
  const [seeding, setSeeding] = useState(false);

  const seed = async () => {
    if (!teamId || !user) return;
    setSeeding(true);
    try {
      await seedDemoReceipts(teamId, user.uid);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6">
      <Dashboard receipts={receipts} loading={loading} onSeed={() => void seed()} seeding={seeding} />
    </main>
  );
}

const total = (r: ReceiptRow) => Object.values(r.entityCounts ?? {}).reduce((a, b) => a + (Number(b) || 0), 0);

function Dashboard({
  receipts,
  loading,
  onSeed,
  seeding,
}: {
  receipts: ReceiptRow[];
  loading: boolean;
  onSeed: () => void;
  seeding: boolean;
}) {
  const kpi = useMemo(() => {
    const byType: Record<string, number> = {};
    for (const r of receipts) for (const [k, v] of Object.entries(r.entityCounts ?? {})) byType[k] = (byType[k] ?? 0) + (Number(v) || 0);
    return {
      protectedItems: receipts.reduce((a, r) => a + total(r), 0),
      piiSent: receipts.reduce((a, r) => a + (Number(r.piiSent) || 0), 0),
      local: receipts.filter((r) => r.route === 'local').length,
      surfaces: [...new Set(receipts.map((r) => r.surface))],
      byType: Object.entries(byType).sort((a, b) => b[1] - a[1]),
    };
  }, [receipts]);
  const maxType = kpi.byType[0]?.[1] ?? 1;

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0">
          <p className="eyebrow text-inkwell-faint">Audit</p>
          <h1 className="font-display mt-1 text-display-page">Compliance dashboard</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-inkwell-soft">
            Last 50 privacy receipts, live from Firestore. No receipt contains text: only counts, a SHA-256 hash and timing.
          </p>
        </div>
        <div className="ml-auto">
          <Button variant="ghost" onClick={onSeed} loading={seeding}>
            Add demo receipts
          </Button>
        </div>
      </div>

      <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Key figures">
        <KpiTile label="Protected items" value={kpi.protectedItems} hint={`${receipts.length} requests`} icon={<Icon icon={Layers} size="sm" />} />
        <KpiTile label="PII sent to the cloud" value={kpi.piiSent} tone="local" hint="Enforced by the leak check and the rules" icon={<Icon icon={ShieldCheck} size="sm" className="text-local" />} />
        <KpiTile label="Cloud calls avoided" value={kpi.local} tone="cloud" hint="Answered fully on-device" icon={<Icon icon={Cpu} size="sm" className="text-cloud" />} />
        <KpiTile label="Surfaces used" value={kpi.surfaces.length} hint={kpi.surfaces.join(' · ') || 'none yet'} />
      </section>

      {kpi.byType.length > 0 && (
        <section className="mt-4 rounded-card border border-inkwell/10 bg-paper-elev p-5 shadow-card" aria-labelledby="types-title">
          <h2 id="types-title" className="text-sm font-semibold text-inkwell">
            Masked by type
          </h2>
          <ul className="mt-3 space-y-1.5">
            {kpi.byType.map(([type, n]) => (
              <li key={type} className="grid grid-cols-[5.5rem_1fr_3rem] items-center gap-3 text-xs">
                <span className="mono-tabular truncate text-inkwell">{type}</span>
                <span className="h-2 rounded-full bg-inkwell/10">
                  <span className="block h-2 rounded-full bg-local/70" style={{ width: `${Math.max(4, (n / maxType) * 100)}%` }} />
                </span>
                <span className="mono-tabular text-right text-inkwell">{n}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-4 overflow-hidden rounded-card border border-inkwell/10 bg-paper-elev shadow-card" aria-labelledby="receipts-title">
        <h2 id="receipts-title" className="border-b border-inkwell/10 px-5 py-3 text-sm font-semibold text-inkwell">
          Privacy receipts
        </h2>
        {loading ? (
          <div className="flex flex-col gap-3 px-5 py-8" role="status" aria-label="Loading receipts">
            <span className="sr-only">Loading receipts…</span>
            <div aria-hidden className="flex flex-col gap-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </div>
        ) : receipts.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No receipts yet"
              body="Send your first sealed request from the workspace — each send leaves a verifiable receipt here."
              action={
                <Link to="/app" className={`inline-flex min-h-touch items-center rounded-input bg-inkwell px-5 text-[15px] font-medium text-paper transition duration-fast ease-airlock hover:bg-inkwell-soft ${FOCUS_RING}`}>
                  Open the workspace
                </Link>
              }
            />
          </div>
        ) : (
          <ReceiptsTable receipts={receipts} />
        )}
      </section>
    </>
  );
}

function middleTruncate(hash: string): string {
  const clean = hash.trim().toLowerCase();
  return clean.length > 20 ? `${clean.slice(0, 10)}…${clean.slice(-6)}` : clean;
}

const ROUTE_CHIP: Record<Route, { tone: 'local' | 'cloud' | 'warn' | 'danger'; label: string }> = {
  local: { tone: 'local', label: 'On-device' },
  cloud: { tone: 'cloud', label: 'Cloud, sealed' },
  outbox: { tone: 'warn', label: 'Queued (sealed)' },
  blocked: { tone: 'danger', label: 'Blocked' },
};

function ReceiptsTable({ receipts }: { receipts: ReceiptRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-[13px]">
        <thead className="text-xs text-inkwell-faint">
          <tr className="border-b border-inkwell/10">
            <th className="px-5 py-2 font-medium" scope="col">When</th>
            <th className="px-3 py-2 font-medium" scope="col">Surface</th>
            <th className="px-3 py-2 font-medium" scope="col">Route</th>
            <th className="px-3 py-2 font-medium" scope="col">Protection</th>
            <th className="px-3 py-2 font-medium" scope="col">Masked</th>
            <th className="px-3 py-2 font-medium" scope="col">PII sent</th>
            <th className="px-3 py-2 text-right font-medium" scope="col">Latency</th>
            <th className="px-5 py-2 font-medium" scope="col">Payload SHA-256</th>
          </tr>
        </thead>
        <tbody>
          {receipts.map((r) => {
            const route = ROUTE_CHIP[r.route] ?? ROUTE_CHIP.cloud;
            const full = r.protectionLevel === 'full';
            return (
              <tr key={r.id} className="border-b border-inkwell/10 last:border-0">
                <td className="whitespace-nowrap px-5 py-2.5 text-inkwell-soft">
                  {receiptDate(r.createdAt)?.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) ?? 'just now'}
                  {r.demo && <span className="ml-2 rounded border border-inkwell/15 px-1 text-[10px] text-inkwell-faint">demo</span>}
                </td>
                <td className="px-3 py-2.5 capitalize text-inkwell">{r.surface}</td>
                <td className="px-3 py-2.5">
                  <Chip tone={route.tone}>{route.label}</Chip>
                  {r.queuedOffline && <span className="ml-1.5 text-[11px] text-warn">via outbox</span>}
                </td>
                <td className="px-3 py-2.5">
                  <Chip
                    tone={full ? 'local' : 'warn'}
                    icon={full ? ShieldCheck : ShieldAlert}
                    title={
                      full
                        ? 'Gemini Nano runs on that device and finds names, health data and more, on top of the rules.'
                        : 'No on-device model on that device: only rules masked the data.'
                    }
                  >
                    {full ? 'Full' : 'Basic'}
                  </Chip>
                </td>
                <td className="mono-tabular px-3 py-2.5 text-inkwell" title={Object.entries(r.entityCounts ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}>
                  {total(r)}
                </td>
                <td className="mono-tabular px-3 py-2.5 text-local">{r.piiSent}</td>
                <td className="mono-tabular px-3 py-2.5 text-right text-inkwell-soft">{r.latencyMs} ms</td>
                <td className="whitespace-nowrap px-5 py-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <code title={r.payloadSha256} className="mono-tabular text-inkwell-soft">
                      {middleTruncate(r.payloadSha256)}
                    </code>
                    <CopyHash hash={r.payloadSha256} />
                    <Link
                      to={`/verify?hash=${encodeURIComponent(r.payloadSha256)}`}
                      className={`inline-flex min-h-touch items-center rounded-lg px-2 text-xs font-medium text-cloud underline-offset-2 hover:underline ${FOCUS_RING}`}
                    >
                      Verify
                    </Link>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CopyHash({ hash }: { hash: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(hash.trim().toLowerCase());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button
      type="button"
      onClick={() => void copy()}
      className={`inline-flex min-h-touch min-w-touch items-center justify-center rounded-lg px-2 text-xs font-medium text-inkwell-soft transition duration-fast ease-airlock hover:bg-paper hover:text-inkwell ${FOCUS_RING}`}
      aria-live="polite"
    >
      <Icon icon={copied ? Check : Copy} size="xs" />
      <span className="ml-1">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}
