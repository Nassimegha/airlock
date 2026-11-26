import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { FOCUS_RING } from '../a11y';
import { Icon } from './Icon';

const VARIANTS = {
  /** Ink button on ivory: the single primary action per view. */
  primary: 'bg-inkwell text-paper hover:bg-inkwell-soft active:bg-inkwell border border-transparent',
  /** Bordered button for secondary actions. */
  ghost: 'border border-inkwell/15 bg-paper-elev text-inkwell hover:border-inkwell/30 active:bg-paper',
  /** Reserved for destructive or leak-blocking actions. */
  danger: 'bg-danger text-white hover:brightness-95 active:brightness-90 border border-transparent',
} as const;

export type ButtonVariant = keyof typeof VARIANTS;

/**
 * Airlock button: primary / ghost / danger plus a loading spinner state. Always at least
 * 44px tall (spec 5.1 touch target) and always shows the focus ring.
 */
export function Button({
  variant = 'primary',
  loading = false,
  icon,
  children,
  className = '',
  disabled,
  ...rest
}: {
  variant?: ButtonVariant;
  loading?: boolean;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'>) {
  const busy = loading || rest['aria-busy'] === true;
  return (
    <button
      type={rest.type ?? 'button'}
      disabled={disabled ?? loading}
      aria-busy={busy || undefined}
      {...rest}
      className={`inline-flex min-h-touch items-center justify-center gap-2 rounded-input px-5 text-[15px] font-medium transition duration-fast ease-airlock disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${FOCUS_RING} ${className}`}
    >
      {loading ? (
        <Icon icon={Loader2} size="sm" className="animate-spin" />
      ) : (
        icon
      )}
      {children}
    </button>
  );
}
