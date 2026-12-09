// Research capture: a public page at the owner's laptop size (1453 × 576), scrolled a step at a time, a viewport
// screenshot per step, plus what the DOM says about how the page shows its product (videos, sticky scrollytelling,
// canvases, animation players, device pictures). A plain headless Chromium with its default user agent: a page that
// refuses it is recorded as refused, never worked around.
//   node capture.mjs OUT_DIR id url [id url ...]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const [OUT, ...rest] = process.argv.slice(2);
const W = 1453, H = 576, STEP = 430, MAXSTEPS = 44;
const b = await chromium.launch();

for (let i = 0; i < rest.length; i += 2) {
  const id = rest[i], url = rest[i + 1];
  const dir = path.join(OUT, id);
  fs.mkdirSync(dir, { recursive: true });
  const meta = { id, url, at: new Date().toISOString(), viewport: [W, H] };
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, locale: 'en-US' });
  const pg = await ctx.newPage();
  try {
    const r = await pg.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    meta.status = r ? r.status() : null;
    meta.finalUrl = pg.url();
    await pg.waitForTimeout(3500);
    meta.title = await pg.title();
    // a consent banner covers the page: press its accept button if there is an obvious one
    for (const re of [/^(accept|accept all|allow all|agree|i agree|got it|ok|aceptar|aceptar todo|aceptar todas)$/i]) {
      const btn = pg.getByRole('button', { name: re }).first();
      if (await btn.isVisible().catch(() => false)) { await btn.click({ timeout: 2000 }).catch(() => {}); meta.consent = true; await pg.waitForTimeout(800); }
    }
    let y = 0, n = 0;
    const height0 = await pg.evaluate(() => document.documentElement.scrollHeight);
    meta.height0 = height0;
    while (n < MAXSTEPS) {
      await pg.evaluate((yy) => window.scrollTo(0, yy), y);
      await pg.waitForTimeout(650);
      await pg.screenshot({ path: path.join(dir, `f${String(n).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 70 });
      n++;
      const h = await pg.evaluate(() => document.documentElement.scrollHeight);
      if (y + H >= h) break;
      y += STEP;
    }
    meta.frames = n;
    meta.dom = await pg.evaluate(({ W, H }) => {
      const vis = (el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
      const vids = [...document.querySelectorAll('video')].map((v) => ({ ...vis(v), autoplay: v.autoplay, loop: v.loop, muted: v.muted, controls: v.controls, dur: isFinite(v.duration) ? Math.round(v.duration * 10) / 10 : null, src: (v.currentSrc || v.querySelector('source')?.src || '').split('?')[0].slice(-80) }));
      const sticky = [];
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        if (cs.position === 'sticky') {
          const p = el.parentElement; const ph = p ? p.getBoundingClientRect().height : 0;
          sticky.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 50), h: Math.round(el.getBoundingClientRect().height), parentH: Math.round(ph) });
        }
      }
      const canv = [...document.querySelectorAll('canvas')].map(vis).filter((r) => r.w > 200 && r.h > 120);
      const lottie = document.querySelectorAll('lottie-player, dotlottie-player, [class*=lottie]').length;
      const rive = document.querySelectorAll('canvas[class*=rive], rive-canvas').length;
      const iframes = [...document.querySelectorAll('iframe')].map((f) => (f.src || '').split('?')[0].slice(0, 80)).filter(Boolean);
      const imgs = [...document.querySelectorAll('img')];
      const device = imgs.filter((im) => /iphone|phone|mockup|device|screen|app-?ui|hand/i.test((im.currentSrc || im.src || '') + ' ' + (im.alt || ''))).length;
      const font = (sel) => { const el = document.querySelector(sel); if (!el) return null; const cs = getComputedStyle(el); return { family: cs.fontFamily.split(',')[0].replace(/["']/g, ''), size: cs.fontSize, weight: cs.fontWeight }; };
      const h1 = document.querySelector('h1');
      const h2s = [...document.querySelectorAll('h2')].map((h) => h.textContent.trim().replace(/\s+/g, ' ').slice(0, 90)).filter(Boolean).slice(0, 30);
      return {
        height: document.documentElement.scrollHeight, heightVh: Math.round((document.documentElement.scrollHeight / H) * 10) / 10,
        videos: vids, sticky: sticky.filter((s) => s.parentH > 1.5 * H).slice(0, 20), stickyAll: sticky.length,
        canvases: canv, lottie, rive, iframes: iframes.slice(0, 8), images: imgs.length, deviceImages: device,
        h1: h1 ? h1.textContent.trim().replace(/\s+/g, ' ').slice(0, 140) : null, h2s,
        fonts: { h1: font('h1'), h2: font('h2'), body: font('p') }, bg: getComputedStyle(document.body).backgroundColor,
      };
    }, { W, H });
  } catch (e) {
    meta.error = String(e).slice(0, 300);
  }
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 1));
  console.log(id, meta.status ?? 'ERR', meta.frames ?? 0, 'frames', meta.dom ? meta.dom.heightVh + ' vh' : '', meta.error ? meta.error.slice(0, 80) : '');
  await ctx.close();
}
await b.close();
