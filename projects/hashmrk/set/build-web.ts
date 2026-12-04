/**
 * Build the HASHMRK app's web export for the film set, from a flag-manager
 * checkout (default ../flag-manager; FLAG_MANAGER_DIR overrides), into
 * out/hashmrk/web. The Supabase URL points at the set's fake host, so every
 * request lands in fixtures.ts; nothing can reach the real backend.
 *
 *   npm run hashmrk:web
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const repo = resolve(process.env.FLAG_MANAGER_DIR ?? '../flag-manager');
const app = join(repo, 'apps', 'native');
if (!existsSync(join(app, 'package.json'))) {
  console.error(`No flag-manager checkout at ${repo} (set FLAG_MANAGER_DIR). Run npm install there first.`);
  process.exit(1);
}
const out = resolve('out/hashmrk/web');
const r = spawnSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', out], {
  cwd: app,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    EXPO_PUBLIC_SUPABASE_URL: 'https://filmset.supabase.co',
    EXPO_PUBLIC_SUPABASE_ANON_KEY: 'film-anon-key',
    EXPO_PUBLIC_WEB_URL: 'http://localhost:8790',
    CI: '1',
  },
});
process.exit(r.status ?? 1);
