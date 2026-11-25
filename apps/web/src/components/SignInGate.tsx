import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { useSession } from '../lib/session';
import { AuthButton } from './Layout';

/** Renders children only for a signed-in user with a team. */
export default function SignInGate({ title, why, children }: { title: string; why: string; children: ReactNode }) {
  const { user, authLoading, teamId, teamError } = useSession();
  if (authLoading || (user && !teamId && !teamError)) {
    return (
      <div className="flex flex-1 items-center justify-center py-24 text-sm text-ink-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> Loading your team…
      </div>
    );
  }
  if (!user) {
    return (
      <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-5 py-24 text-center">
        <h1 className="text-xl font-semibold text-ink-100">{title}</h1>
        <p className="mt-2 text-sm text-ink-400">{why}</p>
        <div className="mt-6">
          <AuthButton />
        </div>
      </div>
    );
  }
  if (teamError) {
    return (
      <div className="mx-auto max-w-md flex-1 px-5 py-24 text-center text-sm text-alert">
        Could not load your team: {teamError}
      </div>
    );
  }
  return <>{children}</>;
}
