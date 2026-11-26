// Shared Tailwind preset for the web app and the extension side panel.
// Section A (legacy dark shell: ink/seal/sky/signal/alert, panel shadow, slide-in/scan/seal)
// is still used by the extension and the old web screens: keep every value until the
// restyle phases migrate them. Section B maps packages/ui/tokens.css ("The Airlock",
// spec 5.1 + 5.4) 1:1 into the theme. Nothing in section B overrides section A:
// the light-theme ink scale lives under `inkwell` because `ink` is the legacy palette.
/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        // --- Section B: Airlock tokens (additive) ---
        display: ['"Instrument Serif"', 'Georgia', '"Times New Roman"', 'serif'],
      },
      colors: {
        ink: {
          950: '#121418',
          900: '#16191E',
          850: '#1B1F25',
          800: '#21252C',
          700: '#2C313A',
          600: '#3A404B',
          500: '#5A6170',
          400: '#8C93A0',
          300: '#B4B9C2',
          200: '#D6D7D9',
          100: '#EDEAE3',
        },
        seal: { DEFAULT: '#5FC4B4', dim: '#1F3A37', deep: '#172926' },
        sky: { DEFAULT: '#9AA8FF', dim: '#262C4A', deep: '#1B1F33' },
        signal: { DEFAULT: '#E8C547', dim: '#3B3317', deep: '#272210' },
        alert: { DEFAULT: '#F08A7E', dim: '#3F2421' },
        // --- Section B: Airlock tokens (additive) ---
        paper: { DEFAULT: '#F5F2EC', elev: '#FBF9F5' },
        inkwell: { DEFAULT: '#16181D', soft: '#4A4F59', faint: '#8A8F98' },
        local: { DEFAULT: '#0E9F6E', soft: '#D7F2E6' },
        cloud: { DEFAULT: '#2F6FEB', soft: '#DCE7FD' },
        warn: { DEFAULT: '#D98A0B', soft: '#FBEBCB' },
        danger: { DEFAULT: '#C2412D' },
      },
      boxShadow: {
        panel: '0 1px 0 0 rgba(255,255,255,0.035) inset',
        // --- Section B: --shadow-1 ---
        card: '0 1px 2px rgba(22,24,29,.06), 0 8px 24px rgba(22,24,29,.06)',
      },
      borderRadius: {
        // --- Section B: --radius-* ---
        card: '20px',
        input: '14px',
        chip: '999px',
      },
      zIndex: {
        // --- Section B: --z-* (base 0 is the Tailwind default) ---
        sticky: '20',
        toast: '60',
        modal: '80',
        'extension-pill': '2147483646',
      },
      screens: {
        // --- Section B: --breakpoint-* (sm 640 and lg 1024 are Tailwind defaults) ---
        xs: '360px',
        wide: '1440px',
      },
      minHeight: {
        // --- Section B: --target-min ---
        touch: '44px',
      },
      minWidth: {
        // --- Section B: --target-min ---
        touch: '44px',
      },
      transitionDuration: {
        // --- Section B: --dur-* ---
        instant: '120ms',
        fast: '180ms',
        med: '320ms',
      },
      transitionTimingFunction: {
        // --- Section B: --ease-out (class: ease-airlock) ---
        airlock: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
      keyframes: {
        'slide-in': { from: { transform: 'translateX(100%)' }, to: { transform: 'none' } },
        scan: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(100%)' } },
        seal: { from: { clipPath: 'inset(0 100% 0 0)' }, to: { clipPath: 'inset(0 0 0 0)' } },
        // --- Section B: Airlock motion (transform/opacity only) ---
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
        'slide-in': 'slide-in .28s cubic-bezier(.2,.8,.2,1) both',
        scan: 'scan 1.4s ease-in-out infinite',
        seal: 'seal .5s cubic-bezier(.2,.8,.2,1) both',
        // --- Section B: Airlock motion ---
        'underline-grow': 'underline-grow 180ms cubic-bezier(.2,.8,.2,1) both',
        'label-pop': 'label-pop 180ms cubic-bezier(.2,.8,.2,1) both',
        shimmer: 'shimmer 600ms cubic-bezier(.2,.8,.2,1) both',
        'skeleton-shimmer': 'skeleton-shimmer 1.6s cubic-bezier(.2,.8,.2,1) infinite',
      },
    },
  },
  plugins: [],
};
