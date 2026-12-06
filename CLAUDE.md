# Studio — agent instructions

A code-driven film studio. A film is TypeScript: pure functions of time for the
camera and the look, one cue list for picture and sound, and a score built in
Web Audio. The product UI in a film is the REAL product, captured frame by
frame under a frozen clock, then filmed in three.js with a physically-minded
camera and film passes. Read `docs/how-it-works.md` before changing the
engine, and `docs/lessons.md` before making a film (it holds the owner's
rulings and what we learned; add to it).

## Layout

- `core/` — pure, DOM-free: `film.ts` (Film, Shot, Look, Cue, formats), `score.ts` (Score, tracks), `curves.ts` (easing, schedule, wander, spring).
- `engine/` — browser runtime: `framing.ts` (coverage and fit-by-content, pure math), `stage.ts` (the phone on its surface), `shaders.ts` (screen subpixels, glass, body, surface, DOF, bloom, final grade), `post.ts` (passes and quality presets), `player.ts` (renders any t), `frames.ts` (captured UI as textures), `audio/` (offline score engine and voices), `films.ts` (discovers `projects/*/films/*/film.ts`), `render-entry.ts` (the headless render page).
- `studio/` + `index.html` — the studio app (live preview, transport, timeline, Camera inspector with look sliders, Mixer).
- `tools/` — Node CLIs: `capture` (UI frames from the real app), `score` (mix, stems, master), `listen` (the listening report), `coverage` (screen vs set per frame), `sheet` (contact sheet), `card` (HTML cards → PNG), `render` (frames → PNG sequence), `encode` (deliverables), `film` (all of it).
- `projects/<project>/` — everything project-specific: `set/` (how to run the real app with demo data), `films/<film>/` (film.ts, beats.ts), `cards/`, `brand/`, `sounds/` (with credits).
- `out/` — generated (gitignored): `out/<project>/<film>/{ui,audio,cards,<format>/frames,deliver}`.

## Rules

- Everything that moves is a function of t (`shotAt`, `lookAt`, `overlayAt`, `uiAt`). No keyframe state, no `Math.random`, no wall clock: the same t must give the same pixels and samples on any machine.
- One cue list per film: the set performs it on the real app, the score plays on it. Never time a sound by hand to a picture event that has a cue.
- Never film real people's data. Sets run on made-up demo data (fixtures) with the network cut.
- UI text in a film is the product's own, in the product's language. Cards and slogans are drafts until the owner approves them; record rulings in `docs/lessons.md`.
- The screen is the picture (owner, 2026-12-04): frame poses by content with `fit()` (`engine/framing.ts`) and keep the set (surface, phone edge) under ~5% of any frame; `npm run coverage` must show it.
- Look at your output. Render stills (`npm run render -- --frames ...`) and read them before claiming a change works; listen-check the score by measuring it (`npm run score` prints LUFS / true peak; `npm run listen` adds the phone band, width, per-moment stem leads and a spectrogram) and looking at the stems' lanes in the studio.
- Keep the core small and project-agnostic. A panel or voice one film needs goes in that film's folder first; promote it to `engine/` when a second film needs it.
- Licenses: every sound and font in `projects/*/` carries its source and license (see `sounds/CREDITS.md`).

## Commands

```bash
npm install
npm run studio                                         # http://localhost:5190
npm run capture -- --film hashmrk/pago                 # UI frames from the real app
npm run score -- --film hashmrk/pago                   # mix + stems + master
npm run card -- --html projects/hashmrk/cards/end.html --out out/hashmrk/pago/cards/end.png
npm run render -- --film hashmrk/pago --quality final  # PNG sequence
npm run encode -- --film hashmrk/pago                  # MP4 with the score
npm run film -- --film hashmrk/pago                    # all of the above
npm run sheet -- --film hashmrk/pago --every 0.75       # contact sheet (preview stills, screen share per still)
npm run coverage -- --film hashmrk/pago --format 9:16   # share of each frame that is screen vs set
npm run motion -- --film hashmrk/pago                   # how fast the camera moves the picture (frame widths/s)
npm run listen -- --film hashmrk/pago                   # listening report + spectrogram/lanes picture
npm run score -- --film hashmrk/pago --takes pull=saw --dir audio-b   # render other takes for an A/B
npm run check                                           # types, framing gate (set ≤ 5%), determinism
```

`STUDIO_GPU=1` asks headless Chromium for the machine's GPU (much faster on a workstation); without it, it renders in software (SwiftShader), which is what cloud sessions use.
