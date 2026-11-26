// Shared motion tokens for "The Airlock" (spec 5.4). These mirror the CSS motion tokens in
// packages/ui/tokens.css so web and extension animate with identical values.
import type { Transition } from 'framer-motion';

/** Cubic-bezier ease for fades. Never linear easing for UI. */
export const EASE_OUT: [number, number, number, number] = [0.2, 0.8, 0.2, 1];

/** Default spring for panel and door movement. */
export const SPRING_UI: Transition = { type: 'spring', stiffness: 300, damping: 28 };

/** Snappier spring for labels, chips and pills. */
export const SPRING_POP: Transition = { type: 'spring', stiffness: 500, damping: 22 };

/** Durations in seconds (match --dur-instant/fast/med). */
export const DUR_INSTANT = 0.12;
export const DUR_FAST = 0.18;
export const DUR_MED = 0.32;

/** Seal step: stagger between frosting chips, and how many animate individually. */
export const STAGGER_MS = 40;
export const MAX_STAGGER = 12;

/** The whole send sequence stays under 2.2 s plus model time. */
export const SEQUENCE_BUDGET_MS = 2200;

/** Cross-fade used when the user prefers reduced motion. */
export const REDUCED_FADE: Transition = { duration: DUR_INSTANT, ease: 'easeOut' };
