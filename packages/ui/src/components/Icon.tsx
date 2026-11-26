import type { LucideIcon } from 'lucide-react';

/** Sizes on the 4px grid. Icons never render at an off-grid size. */
const SIZES = { xs: 12, sm: 16, md: 20, lg: 24, xl: 32 } as const;

export type IconSize = keyof typeof SIZES;

/**
 * The only way to render an icon in Airlock UI: pins the Lucide 1.5px stroke and
 * 4px-grid sizes so every surface (web, extension, Android-webview) looks identical.
 * Decorative by default; the parent control carries the accessible name.
 */
export function Icon({
  icon: Lucide,
  size = 'sm',
  className = '',
  decorative = true,
  label,
}: {
  icon: LucideIcon;
  size?: IconSize;
  className?: string;
  decorative?: boolean;
  label?: string;
}) {
  const px = SIZES[size];
  return (
    <Lucide
      width={px}
      height={px}
      strokeWidth={1.5}
      className={`shrink-0 ${className}`}
      aria-hidden={decorative}
      aria-label={decorative ? undefined : label}
      role={decorative ? undefined : 'img'}
    />
  );
}
