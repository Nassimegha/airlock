import { Link } from 'react-router-dom';
import { ArrowRight, Chrome, Cloud, Cpu, Globe, Smartphone } from 'lucide-react';
import { AuthButton, Logo } from '../components/Layout';

const STEPS = [
  {
    n: '01',
    title: 'Mask',
    where: 'On your device · Gemini Nano',
    tone: 'text-seal',
    body: (
      <>
        <span className="token">PERSON_1</span>, born <span className="token">DATE_1</span>, called from <span className="token">PHONE_1</span>{' '}
        about her <span className="token">HEALTH_1</span>.
      </>
    ),
    note: 'Names, national IDs, passports, bank accounts, cards, phones, health data, amounts and your team terms become tokens.',
  },
  {
    n: '02',
    title: 'Reason',
    where: 'In the cloud · Gemini',
    tone: 'text-sky',
    body: (
      <>
        Dear <span className="token">PERSON_1</span>, thank you for letting us know about your <span className="token">HEALTH_1</span>. Here are
        the next steps…
      </>
    ),
    note: 'Cloud Gemini only ever sees tokens. A leak check runs on every payload; if it fails, nothing is sent.',
  },
  {
    n: '03',
    title: 'Restore',
    where: 'On your device',
    tone: 'text-seal',
    body: <>Dear Sarah Mitchell, thank you for letting us know about your asthma. Here are the next steps…</>,
    note: 'Tokens are swapped back with the real values locally. A privacy receipt keeps counts and a hash, never text.',
  },
];

export default function Landing() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex h-16 max-w-6xl items-center px-5">
        <Logo />
        <div className="ml-auto flex items-center gap-2">
          <AuthButton />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5">
        <section className="pb-16 pt-14 sm:pt-20">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-ink-400">Firebase AI Logic · hybrid inference</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.1] tracking-tight text-ink-100 sm:text-6xl">
            Use any AI at work without leaking a single secret.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-300">
            Airlock masks personal data on your device with Gemini Nano, lets cloud Gemini do the heavy thinking on the masked text, then puts the real
            values back, locally.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to="/app" className="btn-primary h-11 px-5 text-[15px]">
              Open Airlock <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link to="/audit" className="btn-ghost h-11 px-5 text-[15px]">
              See the audit trail
            </Link>
          </div>
        </section>

        <section aria-label="How it works" className="grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <article key={s.n} className="panel flex flex-col p-5">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs text-ink-500">{s.n}</span>
                <h2 className="text-xl font-semibold text-ink-100">{s.title}</h2>
              </div>
              <p className={`mt-1 text-xs font-medium ${s.tone}`}>{s.where}</p>
              <p className="mt-4 rounded-xl border border-ink-800 bg-ink-950 p-3 text-[14px] leading-7 text-ink-200">{s.body}</p>
              <p className="mt-4 text-sm leading-relaxed text-ink-400">{s.note}</p>
            </article>
          ))}
        </section>

        <section className="mt-16 grid gap-10 border-t border-ink-800 py-14 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-ink-100">Why hybrid</h2>
            <ul className="mt-5 space-y-4 text-[15px] leading-relaxed text-ink-300">
              <li className="flex gap-3">
                <Cpu className="mt-1 h-4 w-4 shrink-0 text-seal" aria-hidden />
                <span>
                  <b className="font-medium text-ink-100">Raw text only meets an on-device model.</b> Detection runs with{' '}
                  <code className="font-mono text-[13px] text-ink-200">ONLY_ON_DEVICE</code>. Simple tasks (summaries, translations) never leave the
                  device at all.
                </span>
              </li>
              <li className="flex gap-3">
                <Cloud className="mt-1 h-4 w-4 shrink-0 text-sky" aria-hidden />
                <span>
                  <b className="font-medium text-ink-100">The cloud does what it is best at.</b> Drafting, legal reasoning and fresh facts with Google
                  Search go to <code className="font-mono text-[13px] text-ink-200">ONLY_IN_CLOUD</code>, on masked text only. Never a raw fallback.
                </span>
              </li>
              <li className="flex gap-3">
                <Globe className="mt-1 h-4 w-4 shrink-0 text-signal" aria-hidden />
                <span>
                  <b className="font-medium text-ink-100">Works on any device, in any country.</b> Without Nano, rules still mask IDs, phones, emails,
                  cards and bank numbers (Basic protection), with locale packs for the US, UK, EU, France, Morocco and India. Offline, masked
                  requests wait in an outbox.
                </span>
              </li>
            </ul>
          </div>
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-ink-100">Where it works</h2>
            <ul className="mt-5 space-y-3 text-[15px] text-ink-300">
              <li className="panel flex items-center gap-3 px-4 py-3">
                <Globe className="h-4 w-4 text-ink-400" aria-hidden /> Web app: paste, mask, send, restore.
              </li>
              <li className="panel flex items-center gap-3 px-4 py-3">
                <Chrome className="h-4 w-4 shrink-0 text-ink-400" aria-hidden /> Chrome extension: side panel, and a warning when you paste into ChatGPT,
                Gemini or Claude.
              </li>
              <li className="panel flex items-center gap-3 px-4 py-3">
                <Smartphone className="h-4 w-4 text-ink-400" aria-hidden /> Android: share any text to Airlock.
              </li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-ink-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-5 py-6 text-xs text-ink-500">
          <span>Airlock · Apache-2.0</span>
          <a href="https://github.com/Nassimegha/airlock" className="hover:text-ink-300" target="_blank" rel="noreferrer">
            Source on GitHub
          </a>
          <span className="ml-auto">Sample data on this site is fictional.</span>
        </div>
      </footer>
    </div>
  );
}
