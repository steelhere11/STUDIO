import { resolve } from 'node:path';
import { defineConfig, type BuildEnvironmentOptions } from 'vite';

import { hostedFiles } from './tools/lib/hosted';
import { studioApi } from './tools/lib/studio-api';

// One dev server for the studio (live preview) and the render page (headless bounce).
// Captured UI frames and renders live under out/, served as /out/...
// `vite build --mode hosted` (npm run studio:hosted) builds the studio alone as static files for a claude.ai page.
export default defineConfig(({ mode }) => {
  const hosted = mode === 'hosted';
  const outDir = 'dist-hosted';
  return {
    root: '.',
    base: hosted ? './' : '/',
    // The studio's server side: edits.json load/save, render jobs, deliveries (tools/lib/studio-api.ts).
    plugins: hosted ? [hostedFiles(outDir)] : [studioApi()],
    publicDir: false,
    server: { port: 5190, strictPort: true, fs: { allow: ['.'] } },
    build: (hosted
      ? { outDir, emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 2000, rollupOptions: { input: { index: resolve(import.meta.dirname, 'index.html') } } }
      : {
          rollupOptions: {
            input: {
              studio: resolve(import.meta.dirname, 'index.html'),
              render: resolve(import.meta.dirname, 'render.html'),
            },
          },
        }) as BuildEnvironmentOptions,
  };
});
