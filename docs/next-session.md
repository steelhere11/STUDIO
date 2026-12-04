# Next session — state and priorities

Written at the hand-off on 2026-12-04. Read `CLAUDE.md`, then this, then
`docs/lessons.md` (the owner's rulings and what we measured), then
`docs/how-it-works.md` and `docs/reference-rex.md`.

## Who and what

- The owner wants a reusable, state-of-the-art system for product videos: social teasers (16:9, 9:16), landing-page hero loops, product films. It must keep improving across rounds and projects. Quality matters more than speed; their time matters too: decide sensible defaults yourself, and ask only what only they can answer.
- Reference: Alasdair Monk's Rex trailer, built from a pixel-checked HTML twin + a three.js stage + Web Audio score + a bespoke studio app (`docs/reference-rex.md`). Second reference: a product video with tilted UI cards, shallow focus, grain, colour only on small icons.
- First client: **HASHMRK** (repo `steelhere11/flag-manager`, Expo app in `apps/native`, web app in `apps/web`, Spanish es-MX UI, night look). Do not change flag-manager for film work; the set runs its web export.
- The owner's machine is an **HP ZBook 15 G5 (Windows)**, not a Mac. The studio must run there (Chrome); `STUDIO_GPU=1` renders on its GPU.

## State

Built and working (all in this repo):
- Engine: stage (phone on a surface, subpixel screen shader, glass, body), passes (golden-angle DOF, bloom chain, shoulder, vignette, grain, aberration), per-aspect framing (one film back short side), overlay cards.
- Score engine: offline Web Audio, tracks with sends, generated reverb, master chain, stems; `npm run score` masters to target and prints LUFS, true peak and band energy.
- Studio app (`npm run studio`): live preview, transport, SMPTE clock, markers, cue dots, dolly curve, score and stem lanes, inspector (ƒ values), look sliders that override `lookAt`, per-stem levels.
- Tools: `capture`, `score`, `card`, `render`, `encode` (master / social / hero), `sheet` (contact sheet), `film` (all), `hashmrk:web` (builds the app's web export for the set).
- HASHMRK set (`projects/hashmrk/set/`): the real app, signed in as the made-up team «Halcones Flag», every backend call answered by `fixtures.ts`, all else blocked; byte-identical across runs. `walk.ts` checks the flow; `script.md` has selectors and timings.
- Films: `hashmrk/pago` («Registrar un pago», 16 s) and `hashmrk/hero` (8 s seamless muted loop on Finanzas).

Rendered in the hand-off session (not in git: `out/` is generated): pago 16:9 master + social, pago 9:16 social, hero 16:9 loop (MP4 + WebM + poster). All frames were looked at; the score was checked only by measurement (nobody has listened to it yet).

## To rebuild everything in a fresh cloud session

```bash
cd /home/user/flag-manager && npm ci                 # ~1 min
cd /home/user/Studio && npm install
npm run hashmrk:web                                    # ~1.5 min (flag-manager must be a sibling, or set FLAG_MANAGER_DIR)
npm run capture -- --film hashmrk/pago                 # ~2.3 min
npm run film -- --film hashmrk/pago --social           # ~35 min in software (score, card, 16:9 frames, encodes)
npm run card -- --html projects/hashmrk/cards/end.html --out out/hashmrk/pago/cards/end-9x16.png --format 9:16
npm run render -- --film hashmrk/pago --format 9:16 && npm run encode -- --film hashmrk/pago --format 9:16 --preset social
npm run render -- --film hashmrk/hero && npm run encode -- --film hashmrk/hero --preset hero --from 0 --to 8
```

Iterate with `npm run sheet -- --film <id>` (preview stills per marker, ~10 s) before any final render. Final 1080p with 256 DOF taps is ~4.5 s/frame in software.

## Open items, in priority order

1. **Repo on GitHub.** The API refused to create `steelhere11/Studio` (403 for the integration). The owner creates it (private, empty) and gives the Claude GitHub App access; then `add_repo` (push) and push `main`.
2. **Owner review of the first film.** Get their notes on picture, pacing and sound, and the pending rulings: slogan «Cobra sin perseguir a nadie.», «klubu.app» on the card, 16 s length, night look. Record every ruling in `docs/lessons.md`.
3. **Sound quality.** The score was designed by measurement only. Likely improvements: a more musical bed than raw saws (filtered wavetable or FM pad), a proper keypad-tick design, stereo width, a sound under the «+» bloom, and an audition flow (alternate takes per track, A/B in the studio).
4. **Studio, toward Monk's:** a mixer panel (mute/solo/fader per track, live, re-rendering the offline score), a shot editor (drag a pose, copy back as code), per-film panels, a frame-accurate A/B of two looks.
5. **Determinism and CI:** a check that renders the same frame twice and compares hashes; typecheck; a short smoke capture.
6. **More formats and films:** 1:1 and 4:5 cards and reframes; next films (attendance QR scan with the scan sounds, family view, coach «+»); a landing-page integration of the hero loop in `apps/web` (a flag-manager task: poster for `prefers-reduced-motion`).
7. **Other projects:** a twin path for products without a web build (HTML twin checked by pixel diff against screenshots).

## How to work

- The owner sees only your final message (focus mode): put what you did, what you found, what you decided and what's next there.
- Look at every output: render stills and read them; read the score's numbers and stems. Never claim a look or a sound works without checking it.
- Long renders: run them in the background and keep working; use a subagent for independent work (the set's fixtures were built that way).
- Commit to this repo as you go; push once the remote exists.
