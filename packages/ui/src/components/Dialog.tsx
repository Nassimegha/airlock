import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { FOCUS_RING } from '../a11y';
import { Icon } from './Icon';

/**
 * Accessible dialog: labelled by its title, closes on Escape, traps Tab focus while open
 * and returns focus to the trigger on close. Body scroll locks while open.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  labelledBy?: string;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<Element | null>(null);
  const headingId = labelledBy ?? titleId;

  useEffect(() => {
    if (!open) return;
    triggerRef.current = document.activeElement;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusables = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey, true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Focus the panel itself first so keyboard users land inside the dialog.
    panelRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = previousOverflow;
      if (triggerRef.current instanceof HTMLElement) triggerRef.current.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-modal flex items-center justify-center p-4">
      <div aria-hidden className="absolute inset-0 bg-inkwell/40" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        className={`relative w-full max-w-md rounded-card bg-paper-elev p-6 shadow-card ${FOCUS_RING}`}
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 id={headingId} className="font-display text-2xl leading-tight text-inkwell">
              {title}
            </h2>
            {description ? <p className="mt-1 text-sm leading-relaxed text-inkwell-soft">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className={`-mr-2 -mt-2 inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-lg text-inkwell-faint transition duration-fast ease-airlock hover:bg-paper hover:text-inkwell ${FOCUS_RING}`}
          >
            <Icon icon={X} size="sm" />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
