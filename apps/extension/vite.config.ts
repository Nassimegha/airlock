import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json';

export default defineConfig({
  plugins: [react(), crx({ manifest })],
  build: {
    // The side panel bundles the Firebase SDK and is loaded from disk, so a large chunk is expected.
    chunkSizeWarningLimit: 1500,
  },
  server: {
    port: 5174,
    hmr: {
      port: 5174,
    },
  },
});
