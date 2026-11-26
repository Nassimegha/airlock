// Team space sections for /team: switcher, invites and join-by-code.
// Presentational components (TeamSwitcherList, InvitesManager, JoinTeamForm) are
// exported so mock-data previews render the same components the page uses.
import { useEffect, useState } from 'react';
import { Check, Copy, Loader2, Ticket, UserPlus, Users } from 'lucide-react';
import {
  INVITE_MAX_DAYS_VALID,
  INVITE_MAX_USES,
  JoinTeamError,
  type Team,
  type TeamInvite,
} from '@airlock/core';
import { createInvite, joinTeam, listInvites, listMyTeams, revokeInvite, switchTeam } from '@airlock/core/firestore';
import { Button, Chip, FOCUS_RING, Icon } from '@airlock/ui';
import { useSession } from '../lib/session';

const JOIN_ERROR_COPY: Record<string, string> = {
  'invalid-code': 'No invite uses this code. Check the code and try again.',
  expired: 'This invite has expired. Ask a team member for a new code.',
  exhausted: 'This invite has already been used the maximum number of times.',
  revoked: 'This invite was revoked. Ask a team member for a new code.',
  'already-member': 'You are already a member of this team.',
};

export function joinErrorMessage(err: unknown): string {
  if (err instanceof JoinTeamError) return JOIN_ERROR_COPY[err.code] ?? 'Could not join this team.';
  if (err instanceof Error && /permission/i.test(err.message)) {
    return 'You do not have access. Ask a team member for a fresh invite code.';
  }
  return 'Could not join this team. Check your connection and try again.';
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      return true;
    } catch {
      return false;
    }
  }
}

function sectionClass(extra = ''): string {
  return `mt-4 rounded-card border border-inkwell/10 bg-paper-elev p-5 shadow-card ${extra}`;
}

// ---------------------------------------------------------------------------------------------
// Team switcher
// ---------------------------------------------------------------------------------------------

export function TeamSwitcherList({
  teams,
  currentTeamId,
  switchingId,
  error,
  onSwitch,
}: {
  teams: Team[];
  currentTeamId: string | null;
  switchingId: string | null;
  error: string | null;
  onSwitch: (teamId: string) => void;
}) {
  return (
    <section className={sectionClass()} aria-labelledby="teams-title">
      <h2 id="teams-title" className="flex items-center gap-2 text-base font-semibold text-inkwell">
        <Icon icon={Users} size="sm" />
        Your teams
      </h2>
      <p className="mt-1 text-sm text-inkwell-soft">
        Each team has its own policy and receipts. Switching reloads the app into that team.
      </p>
      {teams.length === 0 ? (
        <p className="mt-4 text-sm text-inkwell-soft">You are in one team. Join another below to see it here.</p>
      ) : (
        <ul className="mt-4 grid gap-2">
          {teams.map((t) => {
            const current = t.id === currentTeamId;
            const switching = t.id === switchingId;
            return (
              <li
                key={t.id}
                className={`flex min-h-touch flex-wrap items-center gap-3 rounded-xl border px-3 py-2.5 ${
                  current ? 'border-local/40 bg-local-soft/50' : 'border-inkwell/10 bg-paper'
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-inkwell">{t.name}</span>
                  <span className="block text-xs text-inkwell-faint">
                    {t.memberUids.length} member{t.memberUids.length === 1 ? '' : 's'}
                  </span>
                </span>
                {current ? (
                  <Chip tone="local" icon={Check}>
                    Current team
                  </Chip>
                ) : (
                  <Button variant="ghost" loading={switching} disabled={switchingId !== null} onClick={() => onSwitch(t.id)}>
                    {switching ? 'Switching…' : 'Switch'}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

export function TeamSwitcherSection() {
  const { user, teamId } = useSession();
  const [teams, setTeams] = useState<Team[]>([]);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    listMyTeams(user.uid)
      .then((rows) => alive && setTeams(rows))
      .catch(() => alive && setTeams([]));
    return () => {
      alive = false;
    };
  }, [user]);

  const onSwitch = async (nextTeamId: string) => {
    if (!user) return;
    setSwitchingId(nextTeamId);
    setError(null);
    try {
      await switchTeam(user.uid, nextTeamId);
      window.location.reload();
    } catch {
      setError('Could not switch teams. Check your connection and try again.');
      setSwitchingId(null);
    }
  };

  return (
    <TeamSwitcherList teams={teams} currentTeamId={teamId} switchingId={switchingId} error={error} onSwitch={onSwitch} />
  );
}

// ---------------------------------------------------------------------------------------------
// Invites
// ---------------------------------------------------------------------------------------------

export type InviteStatus = 'active' | 'revoked' | 'expired' | 'exhausted';

export function inviteStatus(invite: TeamInvite, nowMs: number = Date.now()): InviteStatus {
  if (invite.revoked) return 'revoked';
  if (invite.expiresAt != null && invite.expiresAt <= nowMs) return 'expired';
  if (invite.uses >= invite.maxUses) return 'exhausted';
  return 'active';
}

function formatExpiry(expiresAt: number | null): string {
  if (expiresAt == null) return 'No expiry shown';
  return `Expires ${new Date(expiresAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

const STATUS_CHIP: Record<InviteStatus, { tone: 'local' | 'neutral' | 'warn' | 'danger'; label: string }> = {
  active: { tone: 'local', label: 'Active' },
  revoked: { tone: 'danger', label: 'Revoked' },
  expired: { tone: 'neutral', label: 'Expired' },
  exhausted: { tone: 'warn', label: 'Used up' },
};

export function InvitesManager({
  invites,
  loading,
  loadError,
  creating,
  createError,
  newCode,
  revokingCode,
  copiedCode,
  onCreate,
  onCopy,
  onRevoke,
  onRetry,
  nowMs,
}: {
  invites: TeamInvite[];
  loading: boolean;
  loadError: string | null;
  creating: boolean;
  createError: string | null;
  newCode: string | null;
  revokingCode: string | null;
  copiedCode: string | null;
  onCreate: (opts: { maxUses: number; daysValid: number }) => void;
  onCopy: (code: string) => void;
  onRevoke: (code: string) => void;
  onRetry: () => void;
  nowMs?: number;
}) {
  const [maxUses, setMaxUses] = useState(5);
  const [daysValid, setDaysValid] = useState(7);

  return (
    <section className={sectionClass()} aria-labelledby="invites-title">
      <h2 id="invites-title" className="flex items-center gap-2 text-base font-semibold text-inkwell">
        <Icon icon={Ticket} size="sm" />
        Invite members
      </h2>
      <p className="mt-1 text-sm text-inkwell-soft">
        Share a code out-of-band. Anyone holding a valid code can join once and will see the team policy and past receipts.
      </p>

      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          onCreate({ maxUses, daysValid });
        }}
      >
        <label className="block text-xs font-medium text-inkwell-soft">
          Uses
          <input
            type="number"
            min={1}
            max={INVITE_MAX_USES}
            value={maxUses}
            onChange={(e) => setMaxUses(Number(e.target.value))}
            className={`mt-1 block min-h-touch w-24 rounded-input border border-inkwell/15 bg-paper px-3 text-sm text-inkwell ${FOCUS_RING}`}
          />
        </label>
        <label className="block text-xs font-medium text-inkwell-soft">
          Valid for (days)
          <input
            type="number"
            min={1}
            max={INVITE_MAX_DAYS_VALID}
            value={daysValid}
            onChange={(e) => setDaysValid(Number(e.target.value))}
            className={`mt-1 block min-h-touch w-24 rounded-input border border-inkwell/15 bg-paper px-3 text-sm text-inkwell ${FOCUS_RING}`}
          />
        </label>
        <Button type="submit" loading={creating}>
          {creating ? 'Creating…' : 'Create invite'}
        </Button>
      </form>
      {createError && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {createError}
        </p>
      )}
      {newCode && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-local/40 bg-local-soft/50 px-3 py-2.5" role="status">
          <span className="mono-tabular text-sm font-semibold tracking-widest text-inkwell">{newCode}</span>
          <Button variant="ghost" icon={<Icon icon={copiedCode === newCode ? Check : Copy} size="sm" />} onClick={() => onCopy(newCode)}>
            {copiedCode === newCode ? 'Copied' : 'Copy code'}
          </Button>
        </div>
      )}

      <div className="mt-4 border-t border-inkwell/10 pt-4">
        <h3 className="text-sm font-semibold text-inkwell">Team invites</h3>
        {loading ? (
          <p className="mt-2 flex items-center gap-2 text-sm text-inkwell-soft">
            <Icon icon={Loader2} size="sm" className="animate-spin" /> Loading invites…
          </p>
        ) : loadError ? (
          <div className="mt-2">
            <p role="alert" className="text-sm text-danger">
              {loadError}
            </p>
            <div className="mt-2">
              <Button variant="ghost" onClick={onRetry}>
                Try again
              </Button>
            </div>
          </div>
        ) : invites.length === 0 ? (
          <p className="mt-2 text-sm text-inkwell-soft">No invites yet. Create one above to grow the team.</p>
        ) : (
          <ul className="mt-2 grid gap-2">
            {invites.map((invite) => {
              const status = inviteStatus(invite, nowMs);
              const chip = STATUS_CHIP[status];
              const revoking = invite.code === revokingCode;
              return (
                <li
                  key={invite.code}
                  className="flex min-h-touch flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-inkwell/10 bg-paper px-3 py-2.5"
                >
                  <span className="mono-tabular min-w-0 flex-1 basis-32 truncate text-sm font-semibold tracking-widest text-inkwell">
                    {invite.code}
                  </span>
                  <Chip tone={chip.tone}>{chip.label}</Chip>
                  <span className="text-xs text-inkwell-soft">
                    {invite.uses}/{invite.maxUses} used · {formatExpiry(invite.expiresAt)}
                  </span>
                  <span className="ml-auto flex items-center gap-2">
                    <Button
                      variant="ghost"
                      icon={<Icon icon={copiedCode === invite.code ? Check : Copy} size="sm" />}
                      onClick={() => onCopy(invite.code)}
                      aria-label={`Copy invite code ${invite.code}`}
                    >
                      {copiedCode === invite.code ? 'Copied' : 'Copy'}
                    </Button>
                    {status === 'active' && (
                      <Button variant="danger" loading={revoking} disabled={revokingCode !== null} onClick={() => onRevoke(invite.code)}>
                        {revoking ? 'Revoking…' : 'Revoke'}
                      </Button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export function InvitesSection() {
  const { user, teamId } = useSession();
  const [invites, setInvites] = useState<TeamInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newCode, setNewCode] = useState<string | null>(null);
  const [revokingCode, setRevokingCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const refresh = () => {
    if (!teamId) return;
    setLoading(true);
    setLoadError(null);
    listInvites(teamId)
      .then((rows) => {
        setInvites(rows);
        setLoading(false);
      })
      .catch(() => {
        setLoadError('Could not load invites. Check your connection and try again.');
        setLoading(false);
      });
  };

  useEffect(refresh, [teamId]);

  const onCreate = async (opts: { maxUses: number; daysValid: number }) => {
    if (!teamId || !user) return;
    setCreating(true);
    setCreateError(null);
    setNewCode(null);
    try {
      const code = await createInvite(teamId, user.uid, opts);
      setNewCode(code);
      refresh();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Could not create the invite.');
    } finally {
      setCreating(false);
    }
  };

  const onCopy = async (code: string) => {
    if (await copyText(code)) {
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode((c) => (c === code ? null : c)), 1800);
    }
  };

  const onRevoke = async (code: string) => {
    setRevokingCode(code);
    try {
      await revokeInvite(code);
      refresh();
    } catch {
      setLoadError('Could not revoke the invite. Check your connection and try again.');
    } finally {
      setRevokingCode(null);
    }
  };

  if (!teamId) return null;
  return (
    <InvitesManager
      invites={invites}
      loading={loading}
      loadError={loadError}
      creating={creating}
      createError={createError}
      newCode={newCode}
      revokingCode={revokingCode}
      copiedCode={copiedCode}
      onCreate={(opts) => void onCreate(opts)}
      onCopy={(code) => void onCopy(code)}
      onRevoke={(code) => void onRevoke(code)}
      onRetry={refresh}
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Join by code
// ---------------------------------------------------------------------------------------------

export function JoinTeamForm({
  joining,
  error,
  joinedTeamName,
  onJoin,
  onOpenTeam,
}: {
  joining: boolean;
  error: string | null;
  joinedTeamName: string | null;
  onJoin: (code: string) => void;
  onOpenTeam: () => void;
}) {
  const [code, setCode] = useState('');

  if (joinedTeamName) {
    return (
      <section className={sectionClass()} aria-labelledby="join-title">
        <h2 id="join-title" className="flex items-center gap-2 text-base font-semibold text-inkwell">
          <Icon icon={UserPlus} size="sm" />
          Join a team
        </h2>
        <div className="mt-4 rounded-input border border-local/30 bg-local-soft/50 p-4" role="status">
          <p className="flex items-center gap-2 text-sm font-semibold text-inkwell">
            <Icon icon={Check} size="sm" />
            You joined {joinedTeamName}.
          </p>
          <p className="mt-1 text-sm text-inkwell-soft">
            Its policy and past receipts are now shared with you.
          </p>
          <div className="mt-3">
            <Button onClick={onOpenTeam}>Open the team</Button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={sectionClass()} aria-labelledby="join-title">
      <h2 id="join-title" className="flex items-center gap-2 text-base font-semibold text-inkwell">
        <Icon icon={UserPlus} size="sm" />
        Join a team
      </h2>
      <p className="mt-1 text-sm text-inkwell-soft">
        Enter the invite code a member shared with you. Joining a team shares its policy and past receipts with you.
      </p>
      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          onJoin(code);
        }}
      >
        <label className="block min-w-0 flex-1 basis-48 text-xs font-medium text-inkwell-soft">
          Invite code
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="e.g. KQ7M2ZX4TA"
            autoComplete="off"
            spellCheck={false}
            maxLength={16}
            className={`mono-tabular mt-1 block min-h-touch w-full rounded-input border border-inkwell/15 bg-paper px-3 text-sm uppercase tracking-widest text-inkwell placeholder:normal-case placeholder:tracking-normal placeholder:text-inkwell-faint ${FOCUS_RING}`}
          />
        </label>
        <Button type="submit" loading={joining} disabled={!code.trim()}>
          {joining ? 'Joining…' : 'Join team'}
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

export function JoinTeamSection() {
  const { user } = useSession();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joinedTeamId, setJoinedTeamId] = useState<string | null>(null);
  const [joinedTeamName, setJoinedTeamName] = useState<string | null>(null);

  const onJoin = async (code: string) => {
    if (!user || !code.trim()) return;
    setJoining(true);
    setError(null);
    try {
      const teamId = await joinTeam(code, user.uid);
      setJoinedTeamId(teamId);
      try {
        const teams = await listMyTeams(user.uid);
        setJoinedTeamName(teams.find((t) => t.id === teamId)?.name ?? 'the team');
      } catch {
        setJoinedTeamName('the team');
      }
    } catch (err) {
      setError(joinErrorMessage(err));
    } finally {
      setJoining(false);
    }
  };

  const onOpenTeam = async () => {
    if (!user || !joinedTeamId) return;
    try {
      await switchTeam(user.uid, joinedTeamId);
    } catch {
      // The switch only selects the current team; the join already succeeded.
    }
    window.location.reload();
  };

  return (
    <JoinTeamForm
      joining={joining}
      error={error}
      joinedTeamName={joinedTeamName}
      onJoin={(code) => void onJoin(code)}
      onOpenTeam={() => void onOpenTeam()}
    />
  );
}
