# Next session — state and priorities

Written at the end of round 2 (2026-12-05). Read `CLAUDE.md`, then this, then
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

## Open items, in priority order

1. **Repo on GitHub.** `steelhere11/Studio` still does not exist (checked 2026-12-05). The owner creates it (private, empty) and gives the Claude GitHub App access; then `add_repo` (push) and push `main`.
2. **Owner review of round 2.** Get notes on the new cut (framing, the receipt, the ending), the sound (a first listen: the studio's Mixer A/Bs round 1's takes against round 2's), and the pending rulings: slogan «Cobra sin perseguir a nadie.», «klubu.app», 18.5 s, night look. Record every ruling in `docs/lessons.md`.
3. **The family's receipt.** The owner asked to see "our receipt". The coach's receipt sheet is now the film's centre; the family's receipt is a page of `apps/web` (`src/app/receipts/[token]/page.tsx`, components in `src/components/receipts/`, PDF at `src/app/api/receipts/public/[token]/pdf/route.tsx`). It reads server-side, on a service-role client: the RPC `get_public_receipt(p_token)` and `receipts.header_snapshot` (`src/lib/queries/receipts.ts`, `loadPublicReceiptRaw`). Playwright routes can't reach server-side fetches, so the set is: `next dev` (or a built `next start`) with the Supabase URL and keys pointed at a small local HTTP server that answers those two reads from fixtures (Sofía's R-0113, the same DEMO data), everything else refused. Then capture the page at 393 pt like the app, and cut to it after «Listo» (the family gets the receipt), or make it its own film (family view).
4. **Sound, round 3** (after the first listen): tune the clicks and the bed by ear, sidechain ducking of the bed under the ticks, per-track EQ in the mixer, a spectrum analyser in the studio.
5. **Studio, toward Monk's:** a shot editor (drag a pose, copy back as code; `fit()` boxes drawn over the viewport), per-film panels, a frame-accurate A/B of two looks.
6. **CI:** `npm run check` exists (types, the framing gate at 5% set for every film in 16:9 and 9:16, two frames rendered in two sessions must match byte for byte; all pass). Left: run it in GitHub Actions once the repo exists, and a short smoke capture (needs flag-manager in CI).
7. **More formats and films:** 1:1 and 4:5 cards and reframes (`fit()` makes these cheap); next films (attendance QR scan with the scan sounds, family view, coach «+»); a landing-page integration of the hero loop in `apps/web` (a flag-manager task: poster for `prefers-reduced-motion`).
8. **Other projects:** a twin path for products without a web build (HTML twin checked by pixel diff against screenshots).

## How to work

- The owner sees only your final message (focus mode): put what you did, what you found, what you decided and what's next there.
- Look at every output: render stills and read them; read the score's numbers, its listening report and picture, and the stems. Never claim a look or a sound works without checking it.
- Long renders: run them in the background and keep working; use a subagent for independent work (the set's fixtures were built that way).
- Commit to this repo as you go; push once the remote exists.
