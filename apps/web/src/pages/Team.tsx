import { useEffect, useState, type KeyboardEvent } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import {
  DEFAULT_LOCALES,
  DEFAULT_MASKED_TYPES,
  INTERNATIONAL_CORE,
  LOCALE_PACKS,
  STRUCTURED_TYPES,
  type EntityType,
  type LocaleId,
} from '@airlock/core';
import { savePolicy } from '@airlock/core/firestore';
import { useSession } from '../lib/session';
import SignInGate from '../components/SignInGate';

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

export default function Team() {
  return (
    <SignInGate title="Team policy" why="Sign in with Google to edit what your team always masks. Policies sync live to every device.">
      <PolicyEditor />
    </SignInGate>
  );
}

function PolicyEditor() {
  const { policy, policyLive, teamId, user } = useSession();
  const [terms, setTerms] = useState<string[]>(policy.customTerms);
  const [types, setTypes] = useState<EntityType[]>(policy.entityTypes);
  const [locales, setLocales] = useState<LocaleId[]>(policy.locales ?? DEFAULT_LOCALES);
  const [draft, setDraft] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState('');

  // Live updates from other devices replace the local draft when nothing is pending.
  useEffect(() => {
    setTerms(policy.customTerms);
    setTypes(policy.entityTypes);
    setLocales(policy.locales ?? DEFAULT_LOCALES);
  }, [policy]);

  const dirty =
    JSON.stringify(terms) !== JSON.stringify(policy.customTerms) ||
    JSON.stringify([...types].sort()) !== JSON.stringify([...policy.entityTypes].sort()) ||
    JSON.stringify([...locales].sort()) !== JSON.stringify([...(policy.locales ?? DEFAULT_LOCALES)].sort());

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
    if (!teamId || !user) return;
    setState('saving');
    try {
      await savePolicy(teamId, user.uid, {
        customTerms: terms,
        entityTypes: [...new Set([...types, ...ALWAYS_ON])],
        locales,
      });
      setState('saved');
      setTimeout(() => setState('idle'), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setState('error');
    }
  };

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-100">Team policy</h1>
          <p className="mt-1 text-sm text-ink-400">
            Applies to the web app and the extension. {policyLive ? 'Synced live with Firestore.' : 'Connecting…'}
          </p>
        </div>
        <button type="button" onClick={save} disabled={!dirty || state === 'saving'} className="btn-primary ml-auto">
          {state === 'saving' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : state === 'saved' ? <Check className="h-4 w-4" aria-hidden /> : null}
          {state === 'saved' ? 'Saved' : 'Save policy'}
        </button>
      </div>
      {state === 'error' && <p className="mt-3 text-sm text-alert">Could not save: {error}</p>}

      <section className="panel mt-6 p-5" aria-labelledby="terms-title">
        <h2 id="terms-title" className="font-semibold text-ink-100">
          Team terms
        </h2>
        <p className="mt-1 text-sm text-ink-400">Client names, case numbers, project code names. Always masked, on every device.</p>
        <div className="field mt-4 flex min-h-[44px] flex-wrap items-center gap-1.5 py-1.5">
          {terms.map((t) => (
            <span key={t} className="inline-flex items-center gap-1 rounded-lg border border-ink-700 bg-ink-850 py-0.5 pl-2 pr-1 text-[13px] text-ink-100">
              {t}
              <button type="button" onClick={() => setTerms(terms.filter((x) => x !== t))} className="rounded p-0.5 text-ink-400 hover:bg-ink-700 hover:text-ink-100" aria-label={`Remove ${t}`}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
            onBlur={addTerm}
            placeholder={terms.length ? 'Add a term…' : 'e.g. Project Falcon, Case No.'}
            className="min-w-[10rem] flex-1 bg-transparent py-1 text-sm outline-none placeholder:text-ink-500"
            aria-label="Add a team term"
          />
        </div>
        <p className="mt-2 text-xs text-ink-500">Press Enter to add. Only the terms are stored, never the documents they appear in.</p>
      </section>

      <section className="panel mt-4 p-5" aria-labelledby="types-title">
        <h2 id="types-title" className="font-semibold text-ink-100">
          What to mask
        </h2>
        <p className="mt-1 text-sm text-ink-400">Identifiers, phones, emails and bank numbers are always masked.</p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {DEFAULT_MASKED_TYPES.map((t) => {
            const locked = ALWAYS_ON.includes(t);
            const on = locked || types.includes(t);
            return (
              <li key={t}>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition ${
                    on ? 'border-ink-600 bg-ink-850' : 'border-ink-800 bg-ink-950'
                  } ${locked ? 'cursor-default' : 'hover:border-ink-600'}`}
                >
                  <input type="checkbox" className="peer sr-only" checked={on} disabled={locked} onChange={() => toggle(t)} />
                  <span
                    className={`relative h-5 w-9 shrink-0 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-seal/60 ${on ? 'bg-seal' : 'bg-ink-700'}`}
                    aria-hidden
                  >
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-ink-950 transition ${on ? 'left-[18px]' : 'left-0.5'}`} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-mono text-xs font-semibold text-ink-100">{t}</span>
                    <span className="block truncate text-xs text-ink-400">{TYPE_INFO[t]}</span>
                  </span>
                  {locked && <span className="ml-auto text-[11px] text-ink-500">Always</span>}
                </label>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="panel mt-4 p-5" aria-labelledby="locales-title">
        <h2 id="locales-title" className="font-semibold text-ink-100">
          Country formats
        </h2>
        <p className="mt-1 text-sm text-ink-400">
          {INTERNATIONAL_CORE.label}: {INTERNATIONAL_CORE.description}
        </p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {LOCALE_PACKS.map((pack) => {
            const on = locales.includes(pack.id);
            return (
              <li key={pack.id}>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition ${
                    on ? 'border-ink-600 bg-ink-850' : 'border-ink-800 bg-ink-950'
                  } hover:border-ink-600`}
                >
                  <input type="checkbox" className="peer sr-only" checked={on} onChange={() => toggleLocale(pack.id)} />
                  <span
                    className={`relative h-5 w-9 shrink-0 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-seal/60 ${on ? 'bg-seal' : 'bg-ink-700'}`}
                    aria-hidden
                  >
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-ink-950 transition ${on ? 'left-[18px]' : 'left-0.5'}`} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-ink-100">
                      {pack.label} <span className="font-mono text-ink-500">{pack.id}</span>
                    </span>
                    <span className="block truncate text-xs text-ink-400">{pack.examples.join(' · ')}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-ink-500">
          The leak check always scans every format, even from a disabled pack: disabling only affects detection.
        </p>
      </section>
    </main>
  );
}
