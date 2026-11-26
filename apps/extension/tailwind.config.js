import preset from '@airlock/ui/preset';

/** @type {import('tailwindcss').Config} */
export default {
  presets: [preset],
  content: ['./sidepanel.html', './src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
};
