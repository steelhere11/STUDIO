/**
 * `next dev` of apps/web for the desk set, pointed at a stub already running (serve.ts), with the set's server clock.
 *   npx tsx projects/hashmrk/set/desk/dev.ts
 */
import { fileURLToPath } from 'node:url';
import { startWeb } from '../receipt/web.ts';
import { SERVER_NOW } from './fixtures.ts';

const web = await startWeb({
  stubOrigin: 'http://127.0.0.1:8791',
  echo: true,
  env: { NODE_OPTIONS: `--require ${fileURLToPath(new URL('./clock.cjs', import.meta.url))}`, FILM_SERVER_NOW: String(SERVER_NOW) },
});
console.log(`[dev] web app on ${web.origin}`);
process.once('SIGINT', () => void web.close().then(() => process.exit(0)));
process.once('SIGTERM', () => void web.close().then(() => process.exit(0)));
