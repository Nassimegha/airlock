// One place for app-wide state: auth, team, policy, Remote Config, network and Nano status.
import { createContext, useContext, type ReactNode } from 'react';
import { useAuth, type User } from '@airlock/core/auth';
import type { NanoStatus, RemoteSettings } from '@airlock/core/firebase';
import type { TeamPolicy } from '@airlock/core';
import { useNanoStatus, useOnline, usePolicy, useRemoteSettings, useTeam } from './hooks';

interface Session {
  user: User | null;
  authLoading: boolean;
  signIn: () => Promise<unknown>;
  signOut: () => Promise<void>;
  teamId: string | null;
  teamError: string | null;
  policy: Omit<TeamPolicy, 'id'>;
  policyLive: boolean;
  settings: RemoteSettings;
  online: boolean;
  nano: NanoStatus | 'checking';
  refreshNano: () => void;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { user, loading, signIn, signOut } = useAuth();
  const { teamId, error } = useTeam(user);
  const { policy, live } = usePolicy(teamId);
  const settings = useRemoteSettings();
  const online = useOnline();
  const { status, refresh } = useNanoStatus();
  return (
    <Ctx.Provider
      value={{
        user,
        authLoading: loading,
        signIn,
        signOut,
        teamId,
        teamError: error,
        policy,
        policyLive: live,
        settings,
        online,
        nano: status,
        refreshNano: refresh,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useSession(): Session {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession must be used inside <SessionProvider>');
  return s;
}
