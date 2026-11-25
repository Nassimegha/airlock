import type { ReactNode } from 'react';

export default function KpiTile({
  label,
  value,
  hint,
  tone,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: 'seal' | 'sky' | 'signal';
  icon?: ReactNode;
}) {
  const color = tone === 'seal' ? 'text-seal' : tone === 'sky' ? 'text-sky' : tone === 'signal' ? 'text-signal' : 'text-ink-100';
  return (
    <div className="panel p-4">
      <div className="flex items-center gap-2 text-[13px] text-ink-400">
        {icon}
        {label}
      </div>
      <div className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${color}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-ink-500">{hint}</div>}
    </div>
  );
}
