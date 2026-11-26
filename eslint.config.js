import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      'apps/android/**',
      '**/.firebase/**',
    ],
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    // Node harness scripts (plain .mjs): allow the Node globals they use, plus
    // `document` which only ever runs inside page.evaluate in the browser.
    files: ['**/e2e/**/*.mjs'],
    languageOptions: {
      globals: {
        URL: 'readonly',
        console: 'readonly',
        process: 'readonly',
        document: 'readonly',
      },
    },
  },
  {
    // Extension mock pages run in the browser: allow the DOM globals they use.
    files: ['apps/extension/e2e/**/*.js'],
    languageOptions: {
      globals: {
        window: 'readonly',
        document: 'readonly',
        URLSearchParams: 'readonly',
      },
    },
  }
);
