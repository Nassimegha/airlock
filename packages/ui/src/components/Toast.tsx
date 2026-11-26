import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, OctagonX, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { FOCUS_RING } from '../a11y';
import { Icon } from './Icon';

const TONES: Record<ToastTone, { icon: LucideIcon; bar: string; role: 'status' | 'alert' }> = {
  success: { icon: CheckCircle2, bar: 'bg-local', role: 'status' },
  info: { icon: Info, bar: 'bg-cloud', role: 'status' },
  warn: { icon: AlertTriangle, bar: 'bg-warn', role: 'status' },
  error: { icon: OctagonX, bar: 'bg-danger', role: 'alert' },
};

export type ToastTone = 'success' | 'info' | 'warn' | 'error';

/**
 * Toast notification: always an icon plus words (never color alone). Errors use
 * role="alert" so screen readers interrupt; other tones use a polite live region.
 * Render inside ToastRegion so stacked toasts share one fixed container.
 */
export function Toast({
  tone,
  title,
  body,
  action,
  onDismiss,
}: {
  tone: ToastTone;
  title: string;
  body?: string;
  action?: ReactNode;
  onDismiss?: () => void;
}) {
  const t = TONES[tone];
  return (
    <div
      role={t.role}
      className="pointer-events-auto flex w-full max-w-sm items-start gap-3 overflow-hidden rounded-card border border-inkwell/10 bg-paper-elev p-4 shadow-card"
    >
      <span aria-hidden className={`mt-0.5 h-8 w-1 shrink-0 rounded-full ${t.bar}`} />
      <span className="mt-0.5 shrink-0 text-inkwell">
        <Icon icon={t.icon} size="sm" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-inkwell">{title}</span>
        {body ? <span className="mt-0.5 block text-sm leading-relaxed text-inkwell-soft">{body}</span> : null}
        {action ? <span className="mt-2 block">{action}</span> : null}
      </span>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className={`-mr-1 -mt-1 inline-flex min-h-touch min-w-touch items-center justify-center rounded-lg text-inkwell-faint transition duration-fast ease-airlock hover:bg-paper hover:text-inkwell ${FOCUS_RING}`}
        >
          <Icon icon={X} size="sm" />
        </button>
      ) : null}
    </div>
  );
}

/** Fixed bottom-right stack for toasts (z-toast), polite by default. */
export function ToastRegion({ children }: { children: ReactNode }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-toast flex flex-col items-end gap-2">
      {children}
    </div>
  );
}
