import { Lock } from 'lucide-react';
import { FOCUS_RING } from '../a11y';
import { Icon } from './Icon';

/**
 * A sealed entity shown as a mono [TYPE_n] pill. Locked pills (structured identifiers that
 * must stay masked) render as plain text; reviewable pills render as buttons that toggle
 * visibility. State is never color alone: the lock icon marks locked pills.
 */
export function TokenPill({
  token,
  type,
  locked = false,
  onToggle,
  title,
}: {
  token: string;
  type: string;
  locked?: boolean;
  onToggle?: () => void;
  title?: string;
}) {
  const label = token.replace(/^\[|\]$/g, '');
  const cls =
    'mono-tabular inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-semibold';
  if (locked || !onToggle) {
    return (
      <span
        title={title ?? `${type}: always masked`}
        aria-label={`${token} (${type}), always masked`}
        className={`${cls} cursor-default border-local/30 bg-local-soft text-inkwell`}
      >
        <Icon icon={Lock} size="xs" />
        {label}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onToggle}
      title={title ?? `${type}: shown to the cloud. Select to mask it again.`}
      aria-label={`${token} (${type})`}
      className={`${cls} border-cloud/30 bg-cloud-soft text-inkwell transition duration-fast ease-airlock hover:border-cloud ${FOCUS_RING}`}
    >
      {label}
    </button>
  );
}
