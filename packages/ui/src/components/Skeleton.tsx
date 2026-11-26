/**
 * Loading skeleton: a shimmer block sized exactly like the content it replaces (pass the
 * same width/height classes). Screen readers hear one "Loading" message, not the shape.
 */
export function Skeleton({ className = '', label = 'Loading' }: { className?: string; label?: string }) {
  return (
    <span role="status" className="inline-block">
      <span className="sr-only">{label}…</span>
      <span aria-hidden className={`block overflow-hidden rounded-lg bg-inkwell/10 ${className}`}>
        <span className="block h-full w-full origin-left animate-skeleton-shimmer bg-gradient-to-r from-transparent via-white/70 to-transparent motion-reduce:animate-none" />
      </span>
    </span>
  );
}
