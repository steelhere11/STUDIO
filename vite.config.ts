import { resolve } from 'node:path';
import { defineConfig } from 'vite';

import { studioApi } from './tools/lib/studio-api';

// One dev server for the studio (live preview) and the render page (headless bounce).
// Captured UI frames and renders live under out/, served as /out/...
export default defineConfig({
  root: '.',
  // The studio's server side: edits.json load/save, render jobs, deliveries (tools/lib/studio-api.ts).
  plugins: [studioApi()],
  publicDir: false,
  server: { port: 5190, strictPort: true, fs: { allow: ['.'] } },
  build: {
    rollupOptions: {
      input: {
        studio: resolve(import.meta.dirname, 'index.html'),
        render: resolve(import.meta.dirname, 'render.html'),
      },
    },
  },
});
