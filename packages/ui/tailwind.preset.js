// Shared Tailwind preset for the web app and the extension side panel.
// Maps packages/ui/tokens.css ("The Airlock", spec 5.1 + 5.4) 1:1 into the theme.
// Light theme only: the legacy dark shell (ink/seal/sky/signal/alert, panel shadow,
// slide-in/scan/seal) was removed once every screen used the light theme.
/** @type {import('tailwindcss').Config} */
export default {
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        display: ['"Instrument Serif"', 'Georgia', '"Times New Roman"', 'serif'],
      },
      colors: {
        paper: { DEFAULT: '#F5F2EC', elev: '#FBF9F5' },
        inkwell: { DEFAULT: '#16181D', soft: '#4A4F59', faint: '#8A8F98' },
        local: { DEFAULT: '#0E9F6E', soft: '#D7F2E6' },
        cloud: { DEFAULT: '#2F6FEB', soft: '#DCE7FD' },
        warn: { DEFAULT: '#D98A0B', soft: '#FBEBCB' },
        danger: { DEFAULT: '#C2412D' },
      },
      boxShadow: {
        // --- --shadow-1 ---
        card: '0 1px 2px rgba(22,24,29,.06), 0 8px 24px rgba(22,24,29,.06)',
      },
      borderRadius: {
        // --- --radius-* ---
        card: '20px',
        input: '14px',
        chip: '999px',
      },
      zIndex: {
        // --- --z-* (base 0 is the Tailwind default) ---
        sticky: '20',
        toast: '60',
        modal: '80',
        'extension-pill': '2147483646',
      },
      screens: {
        // --- --breakpoint-* (sm 640 and lg 1024 are Tailwind defaults) ---
        xs: '360px',
        wide: '1440px',
      },
      minHeight: {
        // --- --target-min ---
        touch: '44px',
      },
      minWidth: {
        // --- --target-min ---
        touch: '44px',
      },
      transitionDuration: {
        // --- --dur-* ---
        instant: '120ms',
        fast: '180ms',
        med: '320ms',
      },
      transitionTimingFunction: {
        // --- --ease-out (class: ease-airlock) ---
        airlock: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
      keyframes: {
        // --- Airlock motion (transform/opacity only) ---
        'underline-grow': { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
        'label-pop': {
          '0%': { opacity: '0', transform: 'scale(0.6)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        shimmer: { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(100%)' } },
        'skeleton-shimmer': {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        // --- Airlock motion ---
        'underline-grow': 'underline-grow 180ms cubic-bezier(.2,.8,.2,1) both',
        'label-pop': 'label-pop 180ms cubic-bezier(.2,.8,.2,1) both',
        shimmer: 'shimmer 600ms cubic-bezier(.2,.8,.2,1) both',
        'skeleton-shimmer': 'skeleton-shimmer 1.6s cubic-bezier(.2,.8,.2,1) infinite',
      },
    },
  },
  plugins: [],
};
