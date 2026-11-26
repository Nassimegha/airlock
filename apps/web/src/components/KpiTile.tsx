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
  tone?: 'local' | 'cloud' | 'warn';
  icon?: ReactNode;
}) {
  const color =
    tone === 'local'
      ? 'text-local'
      : tone === 'cloud'
        ? 'text-cloud'
        : tone === 'warn'
          ? 'text-warn'
          : 'text-inkwell';
  return (
    <div className="rounded-card border border-inkwell/10 bg-paper-elev p-4 shadow-card">
      <div className="flex items-center gap-2 text-[13px] font-medium text-inkwell-soft">
        {icon}
        {label}
      </div>
      <div className={`font-display mt-2 text-4xl tabular-nums ${color}`}>{value}</div>
      {hint && <div className="mt-1 min-w-0 truncate text-xs text-inkwell-faint" title={hint}>{hint}</div>}
    </div>
  );
}
