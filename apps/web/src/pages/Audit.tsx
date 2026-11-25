import { useMemo, useState } from 'react';
import { Cpu, Database, Layers, Loader2, ShieldCheck } from 'lucide-react';
import { ProtectionBadge, RouteBadge } from '@airlock/ui';
import { receiptDate, seedDemoReceipts } from '@airlock/core/firestore';
import { useSession } from '../lib/session';
import { useReceipts, type ReceiptRow } from '../lib/hooks';
import KpiTile from '../components/KpiTile';
import SignInGate from '../components/SignInGate';

export default function Audit() {
  return (
    <SignInGate title="Compliance dashboard" why="Sign in with Google to see your team’s privacy receipts. Receipts hold counts and a hash, never text.">
      <Dashboard />
    </SignInGate>
  );
}

const total = (r: ReceiptRow) => Object.values(r.entityCounts ?? {}).reduce((a, b) => a + (Number(b) || 0), 0);

function Dashboard() {
  const { teamId, user } = useSession();
  const { receipts, loading } = useReceipts(teamId);
  const [seeding, setSeeding] = useState(false);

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
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-5 py-8">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-100">Compliance dashboard</h1>
          <p className="mt-1 text-sm text-ink-400">Last 50 privacy receipts, live from Firestore. No receipt contains text: only counts, a SHA-256 hash and timing.</p>
        </div>
        <button type="button" onClick={seed} disabled={seeding} className="btn-ghost ml-auto h-9 text-xs">
          {seeding ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Database className="h-3.5 w-3.5" aria-hidden />}
          Add demo receipts
        </button>
      </div>

      <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Key figures">
        <KpiTile label="Protected items" value={kpi.protectedItems} hint={`${receipts.length} requests`} icon={<Layers className="h-4 w-4" aria-hidden />} />
        <KpiTile label="PII sent to the cloud" value={kpi.piiSent} tone="seal" hint="Enforced by the leak check and the rules" icon={<ShieldCheck className="h-4 w-4" aria-hidden />} />
        <KpiTile label="Cloud calls avoided" value={kpi.local} tone="sky" hint="Answered fully on-device" icon={<Cpu className="h-4 w-4" aria-hidden />} />
        <KpiTile label="Surfaces used" value={kpi.surfaces.length} hint={kpi.surfaces.join(' · ') || 'none yet'} />
      </section>

      {kpi.byType.length > 0 && (
        <section className="panel mt-4 p-5" aria-labelledby="types-title">
          <h2 id="types-title" className="text-sm font-semibold text-ink-100">
            Masked by type
          </h2>
          <ul className="mt-3 space-y-1.5">
            {kpi.byType.map(([type, n]) => (
              <li key={type} className="grid grid-cols-[5.5rem_1fr_3rem] items-center gap-3 text-xs">
                <span className="font-mono text-ink-300">{type}</span>
                <span className="h-2 rounded-full bg-ink-800">
                  <span className="block h-2 rounded-full bg-signal/80" style={{ width: `${Math.max(4, (n / maxType) * 100)}%` }} />
                </span>
                <span className="text-right font-mono tabular-nums text-ink-200">{n}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel mt-4 overflow-hidden" aria-labelledby="receipts-title">
        <h2 id="receipts-title" className="border-b border-ink-800 px-5 py-3 text-sm font-semibold text-ink-100">
          Privacy receipts
        </h2>
        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-ink-400">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> Loading receipts…
          </div>
        ) : receipts.length === 0 ? (
          <div className="px-5 py-16 text-center text-sm text-ink-400">
            No receipts yet. Send a request from the workspace, or add demo receipts.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead className="text-xs text-ink-500">
                <tr className="border-b border-ink-800">
                  <th className="px-5 py-2 font-medium">When</th>
                  <th className="px-3 py-2 font-medium">Surface</th>
                  <th className="px-3 py-2 font-medium">Route</th>
                  <th className="px-3 py-2 font-medium">Protection</th>
                  <th className="px-3 py-2 font-medium">Masked</th>
                  <th className="px-3 py-2 font-medium">PII sent</th>
                  <th className="px-3 py-2 text-right font-medium">Latency</th>
                  <th className="px-5 py-2 font-medium">Payload SHA-256</th>
                </tr>
              </thead>
              <tbody>
                {receipts.map((r) => (
                  <tr key={r.id} className="border-b border-ink-800/70 last:border-0 hover:bg-ink-850/60">
                    <td className="whitespace-nowrap px-5 py-2.5 text-ink-300">
                      {receiptDate(r.createdAt)?.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) ?? 'just now'}
                      {r.demo && <span className="ml-2 rounded border border-ink-700 px-1 text-[10px] text-ink-500">demo</span>}
                    </td>
                    <td className="px-3 py-2.5 capitalize text-ink-200">{r.surface}</td>
                    <td className="px-3 py-2.5">
                      <RouteBadge route={r.route} />
                      {r.queuedOffline && <span className="ml-1.5 text-[11px] text-signal">via outbox</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      <ProtectionBadge level={r.protectionLevel} compact />
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-ink-200" title={Object.entries(r.entityCounts ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}>
                      {total(r)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-seal">{r.piiSent}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink-300">{r.latencyMs} ms</td>
                    <td className="px-5 py-2.5 font-mono text-[11.5px] text-ink-500" title={r.payloadSha256}>
                      {r.payloadSha256.slice(0, 12)}…
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
