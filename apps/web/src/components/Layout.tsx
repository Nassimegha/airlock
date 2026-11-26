import { NavLink, Link, Outlet } from 'react-router-dom';
import { LogIn, LogOut } from 'lucide-react';
import { FOCUS_RING } from '@airlock/ui';
import { useSession } from '../lib/session';

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight text-inkwell ${className}`}>
      <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#16181D" />
        <rect x="7" y="9" width="7" height="14" rx="2" fill="#0E9F6E" />
        <rect x="18" y="9" width="7" height="14" rx="2" fill="#2F6FEB" />
        <rect x="14.5" y="14.5" width="3" height="3" rx="1" fill="#D98A0B" />
      </svg>
      Airlock
    </span>
  );
}

export function AuthButton({ compact }: { compact?: boolean }) {
  const { user, authLoading, signIn, signOut } = useSession();
  if (authLoading) return <span className="h-8 w-20 animate-pulse rounded-xl bg-inkwell/10" aria-hidden />;
  if (user) {
    return (
      <button
        type="button"
        onClick={() => signOut()}
        className={`inline-flex h-8 items-center gap-2 rounded-xl border border-inkwell/15 bg-paper-elev px-2.5 text-xs font-medium text-inkwell transition duration-fast ease-airlock hover:border-inkwell/30 ${FOCUS_RING}`}
        title={user.email ?? ''}
      >
        {user.photoURL ? (
          <img src={user.photoURL} alt="" className="h-5 w-5 rounded-full" referrerPolicy="no-referrer" />
        ) : null}
        {!compact && <span className="max-w-[9rem] truncate">{user.displayName ?? 'Signed in'}</span>}
        <LogOut className="h-3.5 w-3.5 text-inkwell-soft" aria-label="Sign out" />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => signIn().catch((err) => console.warn('Sign-in cancelled or failed:', err?.code))}
      className={`inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-xl border border-inkwell/15 bg-paper-elev px-3 text-xs font-medium text-inkwell transition duration-fast ease-airlock hover:border-inkwell/30 ${FOCUS_RING}`}
    >
      <LogIn className="h-3.5 w-3.5" aria-hidden />
      <span className="sm:hidden">Sign in</span>
      <span className="hidden sm:inline">Sign in with Google</span>
    </button>
  );
}

const NAV = [
  { to: '/app', label: 'Workspace' },
  { to: '/team', label: 'Team' },
  { to: '/audit', label: 'Audit' },
  { to: '/verify', label: 'Verify' },
];

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col bg-paper text-inkwell">
      <header className="sticky top-0 z-sticky border-b border-inkwell/10 bg-paper/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-2 px-3 sm:gap-6 sm:px-6">
          <Link to="/" aria-label="Airlock home" className={`shrink-0 rounded-lg ${FOCUS_RING}`}>
            <Logo />
          </Link>
          <nav className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto whitespace-nowrap text-[13px] sm:gap-1 sm:text-sm" aria-label="Main">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  `rounded-lg px-2 py-1.5 transition duration-fast ease-airlock ${FOCUS_RING} sm:px-2.5 ${
                    isActive ? 'bg-inkwell/10 font-medium text-inkwell' : 'text-inkwell-soft hover:text-inkwell'
                  }`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto shrink-0">
            <AuthButton />
          </div>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
