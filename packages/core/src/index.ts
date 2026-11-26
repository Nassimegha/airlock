// Pure logic only (no Firebase, no React): safe to import anywhere, including tests and workers.
// Firebase wiring lives in subpaths: '@airlock/core/firebase', '@airlock/core/auth', '@airlock/core/firestore'.
export * from './types';
export * from './validators';
export * from './lexicon';
export * from './locales';
export * from './regexMask';
export * from './tokenVault';
export * from './mask';
export * from './rehydrate';
export * from './leakCheck';
export * from './router';
export * from './nanoMask';
export * from './pipeline';
export * from './outbox';
export * from './hash';
export * from './samples';
