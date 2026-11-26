import { useEffect, useState, type KeyboardEvent } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import {
  DEFAULT_BLOCK_THRESHOLD,
  DEFAULT_LOCALES,
  DEFAULT_MASKED_TYPES,
  DEFAULT_MASKING_MODE,
  INTERNATIONAL_CORE,
  LOCALE_PACKS,
  STRUCTURED_TYPES,
  type EntityType,
  type LocaleId,
  type SealMode,
} from '@airlock/core';
import { savePolicy } from '@airlock/core/firestore';
import { Button, Chip, FOCUS_RING, Icon } from '@airlock/ui';
import { useSession } from '../lib/session';
import SignInGate from '../components/SignInGate';
import { InvitesSection, JoinTeamSection, TeamSwitcherSection } from './TeamSpaces';

const TYPE_INFO: Record<string, string> = {
  PERSON: 'People’s names',
  ORG: 'Companies, clinics, courts',
  HEALTH: 'Illnesses, treatments, sick leave',
  ADDRESS: 'Streets, postcodes, places',
  ID: 'Case, file, contract and VAT numbers',
  NATIONAL_ID: 'SSN, NI number, NIR, CIN, Aadhaar…',
  PASSPORT: 'Passport numbers',
  MONEY: 'Amounts and salaries',
  PHONE: 'Phone numbers, any country',
  EMAIL: 'Email addresses',
  IBAN: 'IBAN (checksum-verified)',
  BANK_ACCOUNT: 'RIB, sort code, routing numbers',
  CARD: 'Payment card numbers',
  DATE: 'Birth dates and specific dates',
  CUSTOM: 'Your team terms below',
};
const ALWAYS_ON = STRUCTURED_TYPES;

type PolicyDraft = {
  customTerms: string[];
  entityTypes: EntityType[];
  locales?: LocaleId[];
  scoreThreshold?: number;
  maskingMode?: SealMode;
};

export default function Team() {
  return (
    <SignInGate title="Team policy" why="Sign in with Google to edit what your team always masks. Policies sync live to every device.">
      <PolicyContainer />
    </SignInGate>
  );
}

function PolicyContainer() {
  const { policy, policyLive, teamId, user } = useSession();
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
      <div className="min-w-0">
        <p className="eyebrow text-inkwell-faint">Team space</p>
        <h1 className="font-display mt-1 text-display-page">Teams, invites and policy</h1>
        <p className="mt-2 text-sm leading-loose text-inkwell-soft">
          Invite members with a code, join other teams, and decide what everyone always masks.
        </p>
      </div>
      <TeamSwitcherSection />
      <InvitesSection />
      <JoinTeamSection />
      <PolicyEditor
        policy={policy}
        live={policyLive}
        onSave={async (draft) => {
          if (!teamId || !user) throw new Error('Sign in first.');
          await savePolicy(teamId, user.uid, {
            customTerms: draft.customTerms,
            entityTypes: [...new Set([...draft.entityTypes, ...ALWAYS_ON])],
            locales: draft.locales,
            scoreThreshold: draft.scoreThreshold,
            maskingMode: draft.maskingMode,
          });
        }}
      />
    </main>
  );
}

export function PolicyEditor({
  policy,
  live,
  onSave,
}: {
  policy: PolicyDraft;
  live: boolean;
  onSave: (draft: {
    customTerms: string[];
    entityTypes: EntityType[];
    locales: LocaleId[];
    scoreThreshold: number;
    maskingMode: SealMode;
  }) => Promise<void>;
}) {
  const [terms, setTerms] = useState<string[]>(policy.customTerms);
  const [types, setTypes] = useState<EntityType[]>(policy.entityTypes);
  const [locales, setLocales] = useState<LocaleId[]>(policy.locales ?? DEFAULT_LOCALES);
  const [threshold, setThreshold] = useState(policy.scoreThreshold ?? DEFAULT_BLOCK_THRESHOLD);
  const [maskingMode, setMaskingMode] = useState<SealMode>(policy.maskingMode ?? DEFAULT_MASKING_MODE);
  const [draft, setDraft] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState('');

  // Live updates from other devices replace the local draft when nothing is pending.
  useEffect(() => {
    setTerms(policy.customTerms);
    setTypes(policy.entityTypes);
    setLocales(policy.locales ?? DEFAULT_LOCALES);
    setThreshold(policy.scoreThreshold ?? DEFAULT_BLOCK_THRESHOLD);
    setMaskingMode(policy.maskingMode ?? DEFAULT_MASKING_MODE);
  }, [policy]);

  const dirty =
    JSON.stringify(terms) !== JSON.stringify(policy.customTerms) ||
    JSON.stringify([...types].sort()) !== JSON.stringify([...policy.entityTypes].sort()) ||
    JSON.stringify([...locales].sort()) !== JSON.stringify([...(policy.locales ?? DEFAULT_LOCALES)].sort()) ||
    threshold !== (policy.scoreThreshold ?? DEFAULT_BLOCK_THRESHOLD) ||
    maskingMode !== (policy.maskingMode ?? DEFAULT_MASKING_MODE);

  const addTerm = () => {
    const t = draft.trim();
    if (t && !terms.some((x) => x.toLowerCase() === t.toLowerCase())) setTerms([...terms, t]);
    setDraft('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTerm();
    } else if (e.key === 'Backspace' && !draft && terms.length) {
      setTerms(terms.slice(0, -1));
    }
  };
  const toggle = (t: EntityType) => setTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  const toggleLocale = (id: LocaleId) =>
    setLocales((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const save = async () => {
    setState('saving');
    setError('');
    try {
      await onSave({
        customTerms: terms,
        entityTypes: [...types],
        locales: [...locales],
        scoreThreshold: threshold,
        maskingMode,
      });
      setState('saved');
      window.setTimeout(() => setState((s) => (s === 'saved' ? 'idle' : s)), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setState('error');
    }
  };

  return (
    <>
      <div className="mt-8 flex flex-wrap items-end gap-3">
        <div className="min-w-0">
          <p className="eyebrow text-inkwell-faint">Team policy</p>
          <h2 className="font-display mt-1 text-2xl">What your team always masks</h2>
          <p className="mt-2 text-sm leading-loose text-inkwell-soft">
            Applies to the web app and the extension.{' '}
            {live ? (
              <Chip tone="local" icon={Check}>Synced live</Chip>
            ) : (
              <Chip icon={Loader2}>Connecting…</Chip>
            )}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {dirty && state !== 'saving' && (
            <span className="inline-flex items-center gap-1.5 text-xs text-inkwell-soft" role="status">
              <span className="h-2 w-2 rounded-full bg-warn" aria-hidden />
              Unsaved changes
            </span>
          )}
          <Button onClick={() => void save()} disabled={!dirty || state === 'saving'} loading={state === 'saving'}>
            {state === 'saved' ? (
              <>
                <Icon icon={Check} size="sm" /> Saved
              </>
            ) : state === 'saving' ? (
              'Saving…'
            ) : (
              'Save policy'
            )}
          </Button>
        </div>
      </div>
      {state === 'error' && (
        <div role="alert" className="mt-4 rounded-input border border-danger/30 bg-danger/10 p-4 text-sm text-inkwell">
          <p className="font-semibold">Could not save the policy</p>
          <p className="mt-1 text-inkwell-soft">{error || 'Something went wrong. Your changes are still here.'}</p>
          <div className="mt-3">
            <Button variant="ghost" onClick={() => void save()}>
              Try again
            </Button>
          </div>
        </div>
      )}

      <section className="mt-6 rounded-card border border-inkwell/10 bg-paper-elev p-5 shadow-card" aria-labelledby="terms-title">
        <h2 id="terms-title" className="text-base font-semibold text-inkwell">
          Team terms
        </h2>
        <p className="mt-1 text-sm text-inkwell-soft">Client names, case numbers, project code names. Always masked, on every device.</p>
        <div className="mt-4 flex min-h-touch flex-wrap items-center gap-1.5 rounded-input border border-inkwell/15 bg-paper px-3 py-1.5">
          {terms.map((t) => (
            <span key={t} className="inline-flex items-center gap-1 rounded-lg border border-inkwell/15 bg-paper-elev py-0.5 pl-2.5 pr-1 text-[13px] text-inkwell">
              {t}
              <button
                type="button"
                onClick={() => setTerms(terms.filter((x) => x !== t))}
                className={`flex min-h-[28px] min-w-[28px] items-center justify-center rounded-md text-inkwell-soft transition duration-fast ease-airlock hover:bg-inkwell/10 hover:text-inkwell ${FOCUS_RING}`}
                aria-label={`Remove ${t}`}
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </span>
          ))}
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
            onBlur={addTerm}
            placeholder={terms.length ? 'Add a term…' : 'e.g. Project Falcon, Case No.'}
            className={`min-w-[10rem] flex-1 bg-transparent py-1 text-sm text-inkwell outline-none placeholder:text-inkwell-faint ${FOCUS_RING} rounded`}
            aria-label="Add a team term"
          />
        </div>
        <p className="mt-2 text-xs text-inkwell-faint">Press Enter to add. Only the terms are stored, never the documents they appear in.</p>
      </section>

      <section className="mt-4 rounded-card border border-inkwell/10 bg-paper-elev p-5 shadow-card" aria-labelledby="types-title">
        <h2 id="types-title" className="text-base font-semibold text-inkwell">
          What to mask
        </h2>
        <p className="mt-1 text-sm text-inkwell-soft">Identifiers, phones, emails and bank numbers are always masked.</p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {DEFAULT_MASKED_TYPES.map((t) => {
            const locked = ALWAYS_ON.includes(t);
            const on = locked || types.includes(t);
            return (
              <li key={t} className="min-w-0">
                <label
                  className={`flex min-h-touch cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition duration-fast ease-airlock ${
                    on ? 'border-local/40 bg-local-soft/50' : 'border-inkwell/10 bg-paper'
                  } ${locked ? 'cursor-default' : 'hover:border-inkwell/25'}`}
                >
                  <input type="checkbox" className="peer sr-only" checked={on} disabled={locked} onChange={() => toggle(t)} />
                  <span
                    className={`relative h-5 w-9 shrink-0 rounded-full transition duration-fast ease-airlock peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-local ${on ? 'bg-local' : 'bg-inkwell/20'}`}
                    aria-hidden
                  >
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition duration-fast ease-airlock ${on ? 'left-[18px]' : 'left-0.5'}`} />
                  </span>
                  <span className="min-w-0">
                    <span className="mono-tabular block font-semibold text-inkwell">{t}</span>
                    <span className="block truncate text-xs text-inkwell-soft">{TYPE_INFO[t]}</span>
                  </span>
                  {locked && <span className="ml-auto shrink-0 text-[11px] text-inkwell-faint">Always</span>}
                </label>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-4 rounded-card border border-inkwell/10 bg-paper-elev p-5 shadow-card" aria-labelledby="locales-title">
        <h2 id="locales-title" className="text-base font-semibold text-inkwell">
          Country formats
        </h2>
        <p className="mt-1 text-sm text-inkwell-soft">
          {INTERNATIONAL_CORE.label}: {INTERNATIONAL_CORE.description}
        </p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {LOCALE_PACKS.map((pack) => {
            const on = locales.includes(pack.id);
            return (
              <li key={pack.id} className="min-w-0">
                <label
                  className={`flex min-h-touch cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition duration-fast ease-airlock hover:border-inkwell/25 ${
                    on ? 'border-local/40 bg-local-soft/50' : 'border-inkwell/10 bg-paper'
                  }`}
                >
                  <input type="checkbox" className="peer sr-only" checked={on} onChange={() => toggleLocale(pack.id)} />
                  <span
                    className={`relative h-5 w-9 shrink-0 rounded-full transition duration-fast ease-airlock peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-local ${on ? 'bg-local' : 'bg-inkwell/20'}`}
                    aria-hidden
                  >
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition duration-fast ease-airlock ${on ? 'left-[18px]' : 'left-0.5'}`} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-inkwell">
                      {pack.label} <span className="mono-tabular font-normal text-inkwell-faint">{pack.id}</span>
                    </span>
                    <span className="block truncate text-xs text-inkwell-soft">{pack.examples.join(' · ')}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-inkwell-faint">
          The leak check always scans every format, even from a disabled pack: disabling only affects detection.
        </p>
      </section>

      <section className="mt-4 rounded-card border border-inkwell/10 bg-paper-elev p-5 shadow-card" aria-labelledby="sealing-title">
        <h2 id="sealing-title" className="text-base font-semibold text-inkwell">
          Sealing style
        </h2>
        <p className="mt-1 text-sm text-inkwell-soft">
          How sealed text carries entities on every device. Originals never leave the device either way.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Sealing style">
          <label
            className={`flex min-h-touch cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition duration-fast ease-airlock hover:border-inkwell/25 ${
              maskingMode === 'tokens' ? 'border-local/40 bg-local-soft/50' : 'border-inkwell/10 bg-paper'
            }`}
          >
            <input
              type="radio"
              name="masking-mode"
              value="tokens"
              checked={maskingMode === 'tokens'}
              onChange={() => setMaskingMode('tokens')}
              className="peer sr-only"
            />
            <span
              className={`mt-1 h-4 w-4 shrink-0 rounded-full border-2 transition duration-fast ease-airlock peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-local ${
                maskingMode === 'tokens' ? 'border-local bg-local' : 'border-inkwell/30 bg-transparent'
              }`}
              aria-hidden
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-inkwell">Opaque tokens</span>
              <span className="block text-xs text-inkwell-soft">
                Clear placeholders like <span className="mono-tabular">[PERSON_1]</span>. Transparent and explicit.
              </span>
            </span>
          </label>
          <label
            className={`flex min-h-touch cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition duration-fast ease-airlock hover:border-inkwell/25 ${
              maskingMode === 'fakes' ? 'border-local/40 bg-local-soft/50' : 'border-inkwell/10 bg-paper'
            }`}
          >
            <input
              type="radio"
              name="masking-mode"
              value="fakes"
              checked={maskingMode === 'fakes'}
              onChange={() => setMaskingMode('fakes')}
              className="peer sr-only"
            />
            <span
              className={`mt-1 h-4 w-4 shrink-0 rounded-full border-2 transition duration-fast ease-airlock peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-local ${
                maskingMode === 'fakes' ? 'border-local bg-local' : 'border-inkwell/30 bg-transparent'
              }`}
              aria-hidden
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-inkwell">Realistic stand-ins</span>
              <span className="block text-xs text-inkwell-soft">
                Consistent fake names and numbers that read naturally. Mapped back when the answer returns.
              </span>
            </span>
          </label>
        </div>
      </section>

      <section className="mt-4 rounded-card border border-inkwell/10 bg-paper-elev p-5 shadow-card" aria-labelledby="threshold-title">
        <h2 id="threshold-title" className="text-base font-semibold text-inkwell">
          Score threshold
        </h2>
        <p className="mt-1 text-sm text-inkwell-soft">
          Sends scoring below this are blocked before anything leaves the device. Higher is stricter.
        </p>
        <div className="mt-4 flex items-center gap-4">
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            aria-label="Score threshold"
            aria-valuetext={`Sends scoring below ${threshold} are blocked`}
            className={`h-2 flex-1 cursor-pointer appearance-none rounded-full bg-inkwell/15 accent-local ${FOCUS_RING}`}
          />
          <output className="mono-tabular w-12 shrink-0 text-right text-lg font-semibold text-inkwell" aria-live="polite">
            {threshold}
          </output>
        </div>
        <div className="mt-1 flex justify-between text-xs text-inkwell-faint" aria-hidden>
          <span>0 · never block</span>
          <span>100 · strictest</span>
        </div>
      </section>
    </>
  );
}
