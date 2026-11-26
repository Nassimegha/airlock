import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Icon } from './Icon';

const TONES = {
  neutral: 'border-inkwell/15 bg-paper-elev text-inkwell-soft',
  /** Local / protected / success. */
  local: 'border-local/30 bg-local-soft text-inkwell',
  /** Cloud. */
  cloud: 'border-cloud/30 bg-cloud-soft text-inkwell',
  /** Warning / risk. */
  warn: 'border-warn/40 bg-warn-soft text-inkwell',
  /** Blocked leaks only. */
  danger: 'border-danger/30 bg-danger/10 text-danger',
} as const;

export type ChipTone = keyof typeof TONES;

/**
 * Small status pill. Status is never color alone: pair every tone with an icon and words.
 */
export function Chip({
  tone = 'neutral',
  icon,
  children,
  className = '',
  title,
}: {
  tone?: ChipTone;
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-chip border px-2.5 py-1 text-xs font-medium ${TONES[tone]} ${className}`}
    >
      {icon ? <Icon icon={icon} size="xs" /> : null}
      {children}
    </span>
  );
}
