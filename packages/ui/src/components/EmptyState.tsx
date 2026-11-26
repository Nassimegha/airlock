import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';
import { Icon } from './Icon';

/**
 * Empty state (first run): a full-sentence explanation plus at most one action.
 * Never an empty panel with no guidance. The action is optional for states
 * whose primary control already sits nearby (e.g. a Send button above).
 */
export function EmptyState({
  icon = Inbox,
  title,
  body,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-inkwell/20 bg-paper-elev px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-paper">
        <Icon icon={icon} size="lg" className="text-inkwell-faint" />
      </span>
      <h3 className="mt-4 text-base font-semibold text-inkwell">{title}</h3>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-inkwell-soft">{body}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
