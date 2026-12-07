/**
 * The desk set's stub as its own process, reloading fixtures.ts on every change (so `next dev` can stay up while the
 * fixtures are written). Also answers GET /__set/hits (every request so far) and POST /__set/reset.
 *   npx tsx projects/hashmrk/set/desk/serve.ts
 */
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startStub } from '../receipt/stub.ts';

const FIX = new URL('./fixtures.ts', import.meta.url);
let mod: typeof import('./fixtures.ts') | null = null;
let stamp = 0;
async function fixtures() {
  const m = statSync(fileURLToPath(FIX)).mtimeMs;
  if (!mod || m !== stamp) {
    mod = (await import(`${FIX.href}?v=${m}`)) as typeof import('./fixtures.ts');
    stamp = m;
    console.log(`[serve] fixtures loaded (${new Date().toISOString()})`);
  }
  return mod;
}

const stub = await startStub({
  log: true,
  answer: async (req) => {
    if (req.url.pathname === '/__set/hits') return { status: 200, json: stub.hits };
    if (req.url.pathname === '/__set/reset') {
      stub.hits.length = 0;
      return { status: 200, json: { ok: true } };
    }
    try {
      return (await fixtures()).answerDesk(req);
    } catch (e) {
      console.log(`[serve] fixtures failed: ${e instanceof Error ? e.message : e}`);
      return { status: 500, json: { message: String(e) } };
    }
  },
});
console.log(`[serve] desk stub on ${stub.origin}`);
