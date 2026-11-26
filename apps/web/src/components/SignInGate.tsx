import type { ReactNode } from 'react';
import { KeyRound } from 'lucide-react';
import { EmptyState, Skeleton } from '@airlock/ui';
import { useSession } from '../lib/session';
import { AuthButton } from './Layout';

/** Renders children only for a signed-in user with a team. */
export default function SignInGate({ title, why, children }: { title: string; why: string; children: ReactNode }) {
  const { user, authLoading, teamId, teamError } = useSession();
  if (authLoading || (user && !teamId && !teamError)) {
    return (
      <div className="mx-auto w-full max-w-3xl flex-1 px-5 py-16" role="status" aria-label="Loading your team">
        <span className="sr-only">Loading your team…</span>
        <div aria-hidden className="flex flex-col gap-3">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-full max-w-md" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    );
  }
  if (!user) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 py-16">
        <EmptyState icon={KeyRound} title={title} body={why} action={<AuthButton />} />
      </main>
    );
  }
  if (teamError) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-5 py-16">
        <div role="alert" className="rounded-card border border-danger/30 bg-danger/10 p-4 text-sm text-inkwell">
          <p className="font-semibold">Could not load your team</p>
          <p className="mt-1 leading-relaxed text-inkwell-soft">{teamError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-3 inline-flex min-h-touch items-center rounded-input bg-inkwell px-5 text-[15px] font-medium text-paper transition duration-fast ease-airlock hover:bg-inkwell-soft"
          >
            Try again
          </button>
        </div>
      </main>
    );
  }
  return <>{children}</>;
}
