# Next session — state and priorities

Written at the end of round 2 (2026-12-05), updated with the owner's first notes (2026-12-06). Read `CLAUDE.md`, then this, then
`docs/lessons.md` (the owner's rulings and what we measured), then
`docs/how-it-works.md` and `docs/reference-rex.md`.

## Who and what

- The owner wants a reusable, state-of-the-art system for product videos: social teasers (16:9, 9:16), landing-page hero loops, product films. It must keep improving across rounds and projects. Quality matters more than speed; their time matters too: decide sensible defaults yourself, and ask only what only they can answer.
- Reference: Alasdair Monk's Rex trailer, built from a pixel-checked HTML twin + a three.js stage + Web Audio score + a bespoke studio app (`docs/reference-rex.md`). Second reference: a product video with tilted UI cards, shallow focus, grain, colour only on small icons.
- First client: **HASHMRK** (repo `steelhere11/flag-manager`, Expo app in `apps/native`, web app in `apps/web`, Spanish es-MX UI, night look). Do not change flag-manager for film work; the set runs its web export.
- The owner's machine is an **HP ZBook 15 G5 (Windows)**, not a Mac. The studio must run there (Chrome); `STUDIO_GPU=1` renders on its GPU.

## Round 2 (2026-12-04/05)

The owner had seen only the opening of «Registrar un pago». Their notes: keep the subpixels in macro (they love them); show much less of the 3D set (the surface and the phone's edge); show the receipt and other parts of the product. No notes yet on sound, the end card, length or the night look. Done:

- **The screen is the picture.** `engine/framing.ts` (coverage + fit-by-content), `npm run coverage`, screen share on the contact sheet, `look.set` sinks the set to black. Pago went from 71% mean screen (80% set at its pull back) to 98% (16:9) / 97% (9:16), no frame over 5% set. The hero loop was reframed the same way (the hero card, 99% screen).
- **New cut of pago (18.5 s):** the opening macro as before; «+»; a camera cut with the app's cut to the player step; amount; form; the camera drops to «Registrar pago» and rides the receipt up; the receipt read in two framings (16:9) or whole (9:16); «Listo» (new cue) drops the sheet over her new R-0113 row; the hero (Pendiente $3,425, Atrasados 0); a macro on «✓ Nadie atrasado», the answer to the opening's red «Atrasado». Black, card.
- **Sound:** designed voices (click, warmPad, bell, whoosh, shimmer), takes per track (round 1's voices kept as takes), per-track reverb returns, `play({ peak })` (round 1's app accent was ~22 dB too quiet), `npm run listen`. Phone-band loss 5.3 → 1.6 LU, width side −17.6 → −10 dB, every event leads its moment.
- **Studio mixer** (Mixer tab): mute, solo, fader, take per track, reverb; live on stems; offline re-render; A/B with the film's mix; copy as JSON; download WAV.
- Render sessions no longer reload on edits (an edit killed a render mid-film).

Deliverables rendered in round 2 (not in git; `out/` is generated): pago 16:9 master (93 MB, −16.2 LUFS) + social (−14.3 LUFS), pago 9:16 social, review copies of both (~6 MB), hero 16:9 loop (MP4 845 KB, WebM 261 KB, poster; the seam's frame step equals the loop's inner steps). Every changed frame was looked at (sheets every 0.75 s, full-res finals); the score was checked by measurement and by its picture. Nobody has listened to it yet.

## To rebuild everything in a fresh cloud session

```bash
cd /home/user/flag-manager && npm ci                 # ~1 min
cd /home/user/Studio && npm install
npm run hashmrk:web                                    # ~1.5 min (flag-manager must be a sibling, or set FLAG_MANAGER_DIR)
npm run capture -- --film hashmrk/pago                 # ~2.5 min (444 frames, ~83 unique)
npm run score -- --film hashmrk/pago && npm run listen -- --film hashmrk/pago
npm run card -- --html projects/hashmrk/cards/end.html --out out/hashmrk/pago/cards/end-16x9.png
npm run card -- --html projects/hashmrk/cards/end.html --out out/hashmrk/pago/cards/end-9x16.png --format 9:16
npm run render -- --film hashmrk/pago                  # ~33 min in software (444 frames × 4.4 s)
npm run render -- --film hashmrk/pago --format 9:16    # ~33 min
npm run render -- --film hashmrk/hero                  # ~14 min
npm run encode -- --film hashmrk/pago && npm run encode -- --film hashmrk/pago --preset social
npm run encode -- --film hashmrk/pago --format 9:16 --preset social
npm run encode -- --film hashmrk/hero --preset hero --from 0 --to 8
npm run encode -- --film hashmrk/pago --preset review   # light copies to send for notes (also --format 9:16)
npm run check                                          # types, framing gate, determinism
```

Iterate with `npm run sheet -- --film <id> --every 0.75` (preview stills with their screen share, ~20 s) and `npm run coverage` before any final render. Render sessions no longer hot-reload, but a resumed render (`--from N`) picks up whatever the code is then: don't change a film's picture code while its frames render.

## Owner's first notes on round 2 (2026-12-06)

They watched `hashmrk-pago-16x9-review.mp4` and will rewatch before a full list of likes and dislikes. So far: **too much motion**; **«Cobra sin perseguir a nadie.» is out as wording, but the message is right**; **the sounds are too high-pitched and dramatic**. All three are in `docs/lessons.md` with what was measured.

## Open items, in priority order

1. **Repo on GitHub: done.** `steelhere11/STUDIO` (private) exists since 2026-12-06 and `main` is pushed. In a new session attach it with `add_repo` (owner `steelhere11`, repo `studio`, push access): it clones to `/home/user/studio` (lower case). Push `main` there as you go.
2. **Get the owner's full notes on round 2** (they are rewatching), and the rulings still open: the slogan's new wording (drafts in `docs/lessons.md`), «klubu.app», 18.5 s, night look, whether they compared the A/B sound files. Record every ruling in `docs/lessons.md` before changing anything they did not ask for.
3. **Round 3, calmer picture** (pago, both formats), measured with `npm run motion`. Proposed targets, to confirm with the owner's full notes: camera visibly moving ≤ 40% of the time (round 2: 77%), mean ≤ 0.3 frame widths/s (0.83), no re-framing faster than ~1.5 (3.7), macro drift ≤ 0.15 (0.45 opening, 1.1 ending); fewer framings, each held ≥ 1.5 s; let the app's own motion (the bloom, the receipt rising, the sheet dropping) play in a still frame; a cut where a big re-framing would whip. Keep: the screen fills the frame (`npm run coverage`), the subpixel macros, the receipt. Add the motion targets to `npm run check` once agreed.
4. **Round 3, calmer and lower sound**, as a new take on each track (keep round 2's as takes for the A/B): bells out or one low soft note (D3–D4), the swell back down an octave and with little build, no riser, no shimmer, softer and lower whooshes, clicks with lower bodies (~500–800 Hz) and less edge, reverb sends ~0.2 and a 2–3 s tail. Targets: centroid ~0.9–1.3 kHz, phone-band loss ≤ 3 LU won in 200–800 Hz, each event still leads its moment (`npm run listen`). Then the owner listens; record what they say.
5. **The end card's new slogan** once the owner picks or writes one (`projects/hashmrk/cards/end.html`, then `npm run card` for 16:9 and 9:16).
6. **The family's receipt.** The owner asked to see "our receipt". The coach's receipt sheet is now the film's centre; the family's receipt is a page of `apps/web` (`src/app/receipts/[token]/page.tsx`, components in `src/components/receipts/`, PDF at `src/app/api/receipts/public/[token]/pdf/route.tsx`). It reads server-side, on a service-role client: the RPC `get_public_receipt(p_token)` and `receipts.header_snapshot` (`src/lib/queries/receipts.ts`, `loadPublicReceiptRaw`). Playwright routes can't reach server-side fetches, so the set is: `next dev` (or a built `next start`) with the Supabase URL and keys pointed at a small local HTTP server that answers those two reads from fixtures (Sofía's R-0113, the same DEMO data), everything else refused. Then capture the page at 393 pt like the app, and cut to it after «Listo» (the family gets the receipt), or make it its own film (family view).
7. **Sound tools:** sidechain ducking of the bed under the ticks, per-track EQ in the mixer, a spectrum analyser in the studio.
8. **Studio, toward Monk's:** a shot editor (drag a pose, copy back as code; `fit()` boxes drawn over the viewport), per-film panels, a frame-accurate A/B of two looks.
9. **CI:** `npm run check` exists (types, the framing gate at 5% set for every film in 16:9 and 9:16, two frames rendered in two sessions must match byte for byte; all pass). Left: run it in GitHub Actions once the repo exists, and a short smoke capture (needs flag-manager in CI).
10. **More formats and films:** 1:1 and 4:5 cards and reframes (`fit()` makes these cheap); next films (attendance QR scan with the scan sounds, family view, coach «+»); a landing-page integration of the hero loop in `apps/web` (a flag-manager task: poster for `prefers-reduced-motion`).
11. **Other projects:** a twin path for products without a web build (HTML twin checked by pixel diff against screenshots).

## How to work

- The owner sees only your final message (focus mode): put what you did, what you found, what you decided and what's next there.
- Look at every output: render stills and read them; read the score's numbers, its listening report and picture, and the stems. Never claim a look or a sound works without checking it.
- Long renders: run them in the background and keep working; use a subagent for independent work (the set's fixtures were built that way).
- Commit to this repo as you go; push once the remote exists.
