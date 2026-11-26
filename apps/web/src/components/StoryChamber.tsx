// Sticky chamber illustration for the landing scroll story. It is built from the real
// shared components (TokenPill, Chip, ScoreRing), not drawings, and shows one of the four
// pipeline steps. All motion is transform/opacity only; under reduced motion the step
// content cross-fades (the parent MotionConfig sets reducedMotion="user").
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Cloud, Cpu, ShieldCheck } from 'lucide-react';
import { Chip, Icon, ScoreRing, TokenPill } from '@airlock/ui';
import { DUR_MED, EASE_OUT, SPRING_UI } from '../lib/motion';

const STEP_LABELS = ['Detect', 'Seal', 'Pass', 'Return'];

export function StoryChamber({ active }: { active: number }) {
  const step = Math.max(0, Math.min(3, active));
  const leftClosed = step >= 1;
  const rightOpen = step >= 2;

  return (
    <div className="glass-clear overflow-hidden rounded-card p-4 sm:p-5" aria-hidden={false}>
      <div className="flex items-center gap-2">
        <p className="eyebrow text-inkwell-soft">The airlock</p>
        <div className="ml-auto flex items-center gap-1.5" role="img" aria-label={`Step ${step + 1} of 4: ${STEP_LABELS[step]}`}>
          {STEP_LABELS.map((label, i) => (
            <span
              key={label}
              title={label}
              className={`h-1.5 rounded-full transition-all duration-med ease-airlock ${i === step ? 'w-5 bg-local' : i < step ? 'w-1.5 bg-local/50' : 'w-1.5 bg-inkwell/15'}`}
            />
          ))}
        </div>
      </div>

      {/* Chamber: two glass doors around the step content. */}
      <div className="relative mt-3 overflow-hidden rounded-input border border-inkwell/10 bg-paper">
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 border-r border-white/70 bg-white/40 backdrop-blur-md sm:w-10"
          initial={false}
          animate={{ x: leftClosed ? 0 : '-110%' }}
          transition={SPRING_UI}
        />
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 border-l border-white/70 bg-white/40 backdrop-blur-md sm:w-10"
          initial={false}
          animate={{ x: rightOpen ? '110%' : 0 }}
          transition={SPRING_UI}
        />
        <div className="min-h-[190px] px-10 py-4 sm:px-12">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: DUR_MED, ease: EASE_OUT }}
            >
              {step === 0 && <DetectMini />}
              {step === 1 && <SealMini />}
              {step === 2 && <PassMini />}
              {step === 3 && <ReturnMini />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 text-xs text-inkwell-soft">
        <Icon icon={step < 2 ? Cpu : step === 2 ? Cloud : ShieldCheck} size="sm" className={step === 2 ? 'text-cloud' : 'text-local'} />
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={step}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DUR_MED, ease: EASE_OUT }}
          >
            {step === 0 && 'Found on this device, while you type.'}
            {step === 1 && 'Sealed on this device. The vault stays here.'}
            {step === 2 && 'Only sealed text reaches the cloud.'}
            {step === 3 && 'Restored on this device, value by value.'}
          </motion.span>
        </AnimatePresence>
      </div>
    </div>
  );
}

function DetectMini() {
  return (
    <div>
      <p className="text-[15px] leading-8 text-inkwell">
        <Hi label="PERSON">Sarah Mitchell</Hi> sent <Hi label="IBAN">DE89 3704 0044 0532 0130 00</Hi> for the refund.
      </p>
      <div className="mt-2">
        <Chip tone="local" icon={Cpu}>On-device</Chip>
      </div>
    </div>
  );
}

function SealMini() {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5 text-[15px] text-inkwell">
        <TokenPill token="[PERSON_1]" type="PERSON" locked />
        <span>sent</span>
        <TokenPill token="[IBAN_1]" type="IBAN" locked />
        <span>for the refund.</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Chip tone="local" icon={ShieldCheck}>Vault stays here</Chip>
      </div>
    </div>
  );
}

function PassMini() {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone="cloud" icon={Cloud} className="whitespace-nowrap">Cloud, sealed</Chip>
        <Icon icon={ArrowRight} size="sm" className="text-cloud" />
        <span className="mono-tabular whitespace-nowrap text-inkwell">PII sent: 0</span>
      </div>
      <div className="alk-pass-track mt-3" aria-hidden>
        <motion.span
          className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-cloud"
          initial={false}
          animate={{ x: ['0%', '220%'] }}
          transition={{ duration: 1.6, ease: EASE_OUT, repeat: Infinity, repeatDelay: 0.6 }}
        />
      </div>
      <p className="mono-tabular mt-2 truncate text-inkwell-faint">[PERSON_1] sent [IBAN_1]…</p>
    </div>
  );
}

function ReturnMini() {
  return (
    <div className="flex items-center gap-4">
      <ScoreRing score={96} size={72} label="Sample privacy score" />
      <div className="min-w-0">
        <p className="text-[15px] leading-relaxed text-inkwell">Dear Sarah Mitchell, your refund is on its way…</p>
        <div className="mt-2">
          <Chip tone="local" icon={ShieldCheck}>Restored here</Chip>
        </div>
      </div>
    </div>
  );
}

/** Static highlight matching the workspace editor style (fictional sample text). */
function Hi({ label, children }: { label: string; children: string }) {
  return (
    <span className="alk-hl">
      {children}
      <span className="alk-hl-tag" aria-hidden>
        {label}
      </span>
      <span className="sr-only"> ({label})</span>
    </span>
  );
}
