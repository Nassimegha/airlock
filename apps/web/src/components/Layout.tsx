import { NavLink, Link, Outlet } from 'react-router-dom';
import { LogIn, LogOut } from 'lucide-react';
import { useSession } from '../lib/session';

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight text-ink-100 ${className}`}>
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

export function AuthButton({ compact }: { compact?: boolean }) {
  const { user, authLoading, signIn, signOut } = useSession();
  if (authLoading) return <span className="h-8 w-20 animate-pulse rounded-xl bg-ink-800" aria-hidden />;
  if (user) {
    return (
      <button type="button" onClick={() => signOut()} className="btn-ghost h-8 px-2.5 text-xs" title={user.email ?? ''}>
        {user.photoURL ? (
          <img src={user.photoURL} alt="" className="h-5 w-5 rounded-full" referrerPolicy="no-referrer" />
        ) : null}
        {!compact && <span className="max-w-[9rem] truncate">{user.displayName ?? 'Signed in'}</span>}
        <LogOut className="h-3.5 w-3.5 text-ink-400" aria-label="Sign out" />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => signIn().catch((err) => console.warn('Sign-in cancelled or failed:', err?.code))}
      className="btn-ghost h-8 whitespace-nowrap px-3 text-xs"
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
];

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-ink-800 bg-ink-950/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-2 px-3 sm:gap-6 sm:px-6">
          <Link to="/" aria-label="Airlock home" className="shrink-0">
            <Logo />
          </Link>
          <nav className="flex items-center gap-0.5 whitespace-nowrap text-[13px] sm:gap-1 sm:text-sm" aria-label="Main">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  `rounded-lg px-2 py-1.5 transition sm:px-2.5 ${
                    isActive ? 'bg-ink-800 text-ink-100' : 'text-ink-400 hover:text-ink-200'
                  }`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto">
            <AuthButton />
          </div>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
