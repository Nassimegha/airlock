/** The Airlock mark and name (same mark as the web app). */
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-semibold tracking-tight text-ink-100">
      <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#21252C" />
        <rect x="7" y="9" width="7" height="14" rx="2" fill="#5FC4B4" />
        <rect x="18" y="9" width="7" height="14" rx="2" fill="#9AA8FF" />
        <rect x="14.5" y="14.5" width="3" height="3" rx="1" fill="#E8C547" />
      </svg>
      Airlock
    </span>
  );
}
