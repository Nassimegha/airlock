// Landing: the 4-step story on scroll (Detect -> Seal -> Pass -> Return) with a sticky
// chamber built from the real UI components. The hero is static markup so it reads before
// fonts or JS finish; the story drives with useScroll + section whileInView (no listeners).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, MotionConfig, useScroll, useSpring } from 'framer-motion';
import { ArrowDown, ArrowRight, Cloud, Cpu, Lock, RotateCcw } from 'lucide-react';
import type { PrivacyReceipt } from '@airlock/core';
import { Chip, FOCUS_RING, Icon, ReceiptCard, TokenPill } from '@airlock/ui';
import { AuthButton, Logo } from '../components/Layout';
import { StoryChamber } from '../components/StoryChamber';
import { DUR_MED, EASE_OUT } from '../lib/motion';

const STAT_URL =
  'https://techcrunch.com/2023/05/02/samsung-bans-use-of-generative-ai-tools-like-chatgpt-after-april-internal-data-leak/';

const STEPS = [
  {
    n: '01',
    title: 'Detect',
    where: 'On your device · Gemini Nano',
    icon: Cpu,
    body: 'Rules and the on-device model find names, IDs, bank numbers, health details and your team terms while you type. Nothing is sent to find them.',
    demo: (
      <p className="text-[15px] leading-8 text-inkwell">
        <span className="alk-hl">Sarah Mitchell<span className="alk-hl-tag" aria-hidden>PERSON</span></span> sent{' '}
        <span className="alk-hl">DE89 3704 0044 0532 0130 00<span className="alk-hl-tag" aria-hidden>IBAN</span></span> for the refund.
      </p>
    ),
  },
  {
    n: '02',
    title: 'Seal',
    where: 'On your device',
    icon: Lock,
    body: 'Each finding becomes an opaque token, or a realistic stand-in. The vault that maps them back never leaves this device.',
    demo: (
      <p className="flex flex-wrap items-center gap-1.5 text-[15px] text-inkwell">
        <TokenPill token="[PERSON_1]" type="PERSON" locked /> sent <TokenPill token="[IBAN_1]" type="IBAN" locked /> for the refund.
      </p>
    ),
  },
  {
    n: '03',
    title: 'Pass',
    where: 'In the cloud · Gemini, sealed only',
    icon: Cloud,
    body: 'Only sealed text travels to the cloud, through a leak check that blocks the send on any finding. The counter reads PII sent: 0 — always.',
    demo: (
      <p className="flex flex-wrap items-center gap-2">
        <Chip tone="cloud" icon={Cloud}>Cloud, sealed</Chip>
        <span className="mono-tabular text-inkwell">PII sent: 0</span>
      </p>
    ),
  },
  {
    n: '04',
    title: 'Return',
    where: 'On your device',
    icon: RotateCcw,
    body: 'The answer comes back sealed and is restored locally, value by value, with a receipt that proves exactly what left the device.',
    demo: (
      <p className="text-[15px] leading-relaxed text-inkwell">
        Dear Sarah Mitchell, your refund is on its way…
      </p>
    ),
  },
];

export default function Landing() {
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll();
  // UI spring from the shared motion tokens (stiffness 300, damping 28).
  const progress = useSpring(scrollYProgress, { stiffness: 300, damping: 28 });

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-paper text-inkwell">
        <div className="aurora-layer" aria-hidden="true" />
        <motion.div
          aria-hidden
          className="fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-local"
          style={{ scaleX: progress }}
        />

        <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-6">
          <Link to="/" aria-label="Airlock home" className={`rounded-lg ${FOCUS_RING}`}>
            <Logo />
          </Link>
          <div className="ml-auto">
            <AuthButton />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          {/* Hero: static markup, readable before fonts or JS finish. */}
          <section className="pb-14 pt-10 sm:pt-16" aria-labelledby="hero-title">
            <p className="eyebrow text-inkwell-soft">A privacy layer for any AI</p>
            <h1 id="hero-title" className="text-display-landing mt-4 max-w-4xl">
              Your team pastes company secrets into AI chatbots.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-inkwell-soft">
              Names, contracts, patient notes, source code. Once pasted, that text lives on someone else&apos;s
              server. In May 2023, Samsung restricted generative AI on company devices after engineers pasted
              internal source code into ChatGPT.{' '}
              <a href={STAT_URL} target="_blank" rel="noreferrer" className={`text-cloud underline underline-offset-2 ${FOCUS_RING}`}>
                (TechCrunch, May 2023)
              </a>
            </p>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-inkwell">
              Airlock fixes this without banning AI: sensitive data is sealed on the device before the cloud
              ever sees it.
            </p>
            <p className="mt-8 text-sm text-inkwell-faint">
              Works on top of <span className="font-medium text-inkwell-soft">ChatGPT</span>
              {' · '}<span className="font-medium text-inkwell-soft">Claude</span>
              {' · '}<span className="font-medium text-inkwell-soft">Gemini</span>
            </p>
            <p className="mt-10 flex items-center gap-2 text-sm text-inkwell-faint" aria-hidden>
              Scroll to see how it works
              <motion.span animate={{ y: [0, 6, 0] }} transition={{ duration: 1.8, ease: EASE_OUT, repeat: Infinity }}>
                <Icon icon={ArrowDown} size="sm" />
              </motion.span>
            </p>
          </section>

          {/* Scroll story: sticky chamber + one step per viewport. */}
          <div className="flex flex-col gap-6 border-t border-inkwell/10 py-14 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
            <div className="sticky top-2 z-10 self-start lg:top-6">
              <StoryChamber active={active} />
            </div>
            <div className="flex flex-col">
              {STEPS.map((s, i) => (
                <motion.section
                  key={s.n}
                  aria-label={`Step ${s.n}: ${s.title}`}
                  className="flex min-h-[70vh] scroll-mt-[380px] flex-col justify-center border-b border-inkwell/10 py-12 last:border-0 lg:min-h-[85vh] lg:scroll-mt-6"
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ amount: 0.4 }}
                  onViewportEnter={() => setActive(i)}
                  transition={{ duration: DUR_MED, ease: EASE_OUT }}
                >
                  <p className="mono-tabular text-inkwell-faint">{s.n}</p>
                  <h2 className="font-display mt-2 text-5xl">{s.title}</h2>
                  <p className={`mt-2 flex items-center gap-2 text-sm font-medium ${i === 2 ? 'text-cloud' : 'text-local'}`}>
                    <Icon icon={s.icon} size="sm" />
                    {s.where}
                  </p>
                  <p className="mt-4 max-w-md text-[16px] leading-relaxed text-inkwell-soft">{s.body}</p>
                  <div className="mt-5 max-w-md rounded-input border border-inkwell/10 bg-paper-elev p-4 shadow-card">
                    {s.demo}
                  </div>
                </motion.section>
              ))}
            </div>
          </div>

          {/* Proof: every send ends with a verifiable receipt. */}
          <motion.section
            aria-labelledby="proof-title"
            className="grid items-center gap-6 border-t border-inkwell/10 py-14 lg:grid-cols-2"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ amount: 0.3 }}
            transition={{ duration: DUR_MED, ease: EASE_OUT }}
          >
            <div>
              <p className="eyebrow text-inkwell-soft">Proof, not promises</p>
              <h2 id="proof-title" className="font-display mt-2 text-4xl">Every send ends with a receipt.</h2>
              <p className="mt-4 max-w-md text-[16px] leading-relaxed text-inkwell-soft">
                Counts, route, latency and the SHA-256 of exactly what left the device — never text. Anyone can
                re-hash the sealed payload and compare.{' '}
                <Link to="/verify" className={`font-medium text-cloud underline underline-offset-2 ${FOCUS_RING}`}>
                  Verify a receipt
                </Link>
              </p>
            </div>
            <div className="mx-auto w-full max-w-md">
              <ReceiptCard receipt={SAMPLE_RECEIPT} verifyHref="/verify" />
            </div>
          </motion.section>

          {/* End: tagline + the single Try Airlock button. */}
          <motion.section
            aria-labelledby="cta-title"
            className="border-t border-inkwell/10 py-20 text-center sm:py-28"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ amount: 0.4 }}
            transition={{ duration: DUR_MED, ease: EASE_OUT }}
          >
            <h2 id="cta-title" className="text-display-landing mx-auto max-w-4xl">
              Use any AI. Leak nothing.
            </h2>
            <div className="mt-8">
              <Link
                to="/app"
                className={`inline-flex min-h-touch items-center justify-center gap-2 rounded-input bg-inkwell px-8 text-[16px] font-medium text-paper transition duration-fast ease-airlock hover:bg-inkwell-soft ${FOCUS_RING}`}
              >
                Try Airlock
                <Icon icon={ArrowRight} size="sm" />
              </Link>
            </div>
            <p className="mt-4 text-sm text-inkwell-faint">No account needed to try the workspace.</p>
          </motion.section>
        </main>

        <footer className="border-t border-inkwell/10">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-4 px-4 py-6 text-xs text-inkwell-faint sm:px-6">
            <span>Airlock · Apache-2.0</span>
            <a href="https://github.com/Nassimegha/airlock" className={`hover:text-inkwell-soft ${FOCUS_RING} rounded`} target="_blank" rel="noreferrer">
              Source on GitHub
            </a>
            <Link to="/verify" className={`hover:text-inkwell-soft ${FOCUS_RING} rounded`}>
              Verify a receipt
            </Link>
            <span className="ml-auto">Sample data on this site is fictional.</span>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}

// Static sample for the landing receipt card (counts and a hash only, never text).
const SAMPLE_RECEIPT: PrivacyReceipt = {
  surface: 'web',
  route: 'cloud',
  entityCounts: { PERSON: 1, IBAN: 1 },
  piiSent: 0,
  payloadSha256: '9f2c4a1e7b83d05f6a94c2e1b7d3085946f1a2c3d4e5f60718293a4b5c6d7e8f',
  latencyMs: 1840,
  protectionLevel: 'full',
  createdAt: Date.now(),
};
