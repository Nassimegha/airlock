// Shared Tailwind preset for the web app and the extension side panel.
// Palette: graphite base, warm paper text, teal = stays on the device, periwinkle = cloud,
// signal yellow = masked tokens (the airlock "hazard tag").
/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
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
      },
      boxShadow: {
        panel: '0 1px 0 0 rgba(255,255,255,0.035) inset',
      },
      keyframes: {
        'slide-in': { from: { transform: 'translateX(100%)' }, to: { transform: 'none' } },
        scan: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(100%)' } },
        seal: { from: { clipPath: 'inset(0 100% 0 0)' }, to: { clipPath: 'inset(0 0 0 0)' } },
      },
      animation: {
        'slide-in': 'slide-in .28s cubic-bezier(.2,.8,.2,1) both',
        scan: 'scan 1.4s ease-in-out infinite',
        seal: 'seal .5s cubic-bezier(.2,.8,.2,1) both',
      },
    },
  },
  plugins: [],
};
