/**
 * The hosted studio: `npm run studio:hosted` builds the studio as static files
 * (dist-hosted/) that a claude.ai page can serve, so the owner can open the
 * editor without installing anything. This plugin copies what the page fetches
 * at run time beside the bundle: every film's UI capture, the sounds and brand
 * files, and the latest review copies (listed in deliveries.json).
 */
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

export function hostedFiles(outDir: string): Plugin {
  return {
    name: 'studio-hosted-files',
    apply: 'build',
    closeBundle() {
      const copy = (from: string) => {
        if (!existsSync(from)) return;
        cpSync(from, join(outDir, from), { recursive: true, filter: (p) => !/\.(txt|md)$/i.test(p) || p.endsWith('OFL.txt') });
      };
      for (const p of readdirSync('projects')) {
        copy(join('projects', p, 'sounds'));
        copy(join('projects', p, 'brand'));
        const films = join('projects', p, 'films');
        if (!existsSync(films)) continue;
        for (const f of readdirSync(films)) copy(join(films, f, 'ui'));
      }
      // The review copies of every film, as delivered: played in the Render tab.
      const deliveries: { name: string; url: string; bytes: number; note?: string }[] = [];
      if (existsSync('out')) {
        for (const p of readdirSync('out')) {
          const pdir = join('out', p);
          if (!statSync(pdir).isDirectory()) continue;
          // A project's web kit (npm run kit → out/<p>/landing): its MP4s, muted loops.
          const kitDir = join(pdir, 'landing');
          if (existsSync(kitDir)) {
            for (const name of readdirSync(kitDir).filter((n) => n.endsWith('.mp4')).sort()) {
              mkdirSync(join(outDir, 'deliver'), { recursive: true });
              cpSync(join(kitDir, name), join(outDir, 'deliver', name));
              deliveries.push({ name, url: `deliver/${name}`, bytes: statSync(join(kitDir, name)).size, note: 'landing page media (muted loop; WebM and posters delivered with it)' });
            }
          }
          for (const f of readdirSync(pdir)) {
            const dir = join(pdir, f, 'deliver');
            if (!existsSync(dir)) continue;
            for (const name of readdirSync(dir).filter((n) => /-review(-[\w-]+)?\.mp4$/.test(n)).sort()) {
              mkdirSync(join(outDir, 'deliver'), { recursive: true });
              cpSync(join(dir, name), join(outDir, 'deliver', name));
              const note = name.includes('sound-r2') ? "round 3's picture with round 2's sound (the A/B)" : undefined;
              deliveries.push({ name, url: `deliver/${name}`, bytes: statSync(join(dir, name)).size, ...(note ? { note } : {}) });
            }
            // The landing page's media (npm run web → deliver/web): the MP4 of each, muted loops.
            const web = join(dir, 'web');
            if (!existsSync(web)) continue;
            for (const name of readdirSync(web).filter((n) => n.endsWith('.mp4')).sort()) {
              mkdirSync(join(outDir, 'deliver'), { recursive: true });
              cpSync(join(web, name), join(outDir, 'deliver', name));
              deliveries.push({ name, url: `deliver/${name}`, bytes: statSync(join(web, name)).size, note: 'landing page loop (muted; MP4 + WebM + posters delivered)' });
            }
          }
        }
      }
      writeFileSync(join(outDir, 'deliveries.json'), `${JSON.stringify(deliveries, null, 2)}\n`);
    },
  };
}
