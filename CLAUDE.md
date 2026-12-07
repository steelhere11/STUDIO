# Studio — agent instructions

A code-driven film studio. A film is TypeScript: pure functions of time for the
camera and the look, one cue list for picture and sound, and a score built in
Web Audio. The product UI in a film is the REAL product, captured frame by
frame under a frozen clock, then filmed in three.js with a physically-minded
camera and film passes. Read `docs/how-it-works.md` before changing the
engine, and `docs/lessons.md` before making a film (it holds the owner's
rulings and what we learned; add to it).

## Layout

- `core/` — pure, DOM-free: `film.ts` (Film, Shot, Look, Cue, formats), `edits.ts` (a film's edits: types, `applyEdits`, `realize`), `score.ts` (Score, tracks, mix overrides), `curves.ts` (easing, schedule, wander, spring).
- `engine/` — browser runtime (plus pure three.js math Node can use): `shots.ts` (the camera as a shot list: poses, shots, cuts and glides, edits applied), `framing.ts` (coverage and fit-by-content), `motion.ts` (image speed, motion stats and targets), `stage.ts` (the phone on its surface), `shaders.ts`, `post.ts`, `player.ts` (renders any t), `frames.ts` (captured UI as textures), `audio/` (offline score engine and voices), `films.ts` (discovers `projects/*/films/*/film.ts`, loads edits.json), `render-entry.ts` (the headless render page).
- `studio/` + `index.html` — the studio, which is also the owner's editor: `main.ts` (preview, transport, timeline with a Shots lane, Look tab), `store.ts` (the edits: draft, save, undo), `panels.ts` (Shots, Card, Render tabs), `mixer.ts` (Mixer tab). Its server side is `tools/lib/studio-api.ts` (a Vite plugin: edits.json load/save, render jobs from `tools/lib/jobs.ts`, deliveries).
- `tools/` — Node CLIs: `capture` (UI frames from the real app), `score` (mix, stems, master), `listen` (the listening report), `coverage` (screen vs set per frame), `motion` (camera motion vs the targets), `sheet` (contact sheet), `card` (HTML cards → PNG, `--film` for a film's own card), `render` (frames → PNG sequence), `encode` (deliverables), `film` (all of it), `check` (types, framing, motion, determinism).
- `projects/<project>/` — everything project-specific: `set/` (how to run the real app with demo data: the phone app's web export; `set/receipt` and `set/desk` run the web app, `next dev`, on a local fake Supabase), `landing/kit.json` (the landing page's media), `films/<film>/` (film.ts, beats.ts, score.ts, layout.json, `ui/` — the captured UI frames, in git — and the owner's `edits.json`), `cards/`, `brand/`, `sounds/` (with credits).
- `out/` — generated (gitignored): `out/<project>/<film>/{audio,cards,<format>/frames,deliver}`.
- `docs/studio-guide.md` — the owner's guide to editing films in the studio (the hosted page and the local setup, every tab, saving).
- The **hosted studio**: `npm run studio:hosted` builds `dist-hosted/` (`tools/lib/hosted.ts` copies the captures, sounds, brand files and review copies; `engine/assets.ts` makes every fetch relative; `studio/persist.ts` saves edits to the page's database). It is published as the owner's claude.ai page; its slug, and how to read their saved edits, are in `docs/next-session.md`.

## Rules

- **`edits.json` is the owner's** (2026-12-06: they edit films in the studio). A film's code holds its defaults; `projects/<p>/films/<f>/edits.json` holds what the owner changed on top (look, shots and frames per format, mix, card words). Read it before changing a film; never overwrite, delete or "clean up" it without asking; if a code change moves something they edited (a shot id, a pose name), keep their edit pointing at the right thing and say so. Films are factories of their edits (`export default function (edits) => Film`); a new film should be one, with a shot-list camera, so the studio can edit it.

- Everything that moves is a function of t (`shotAt`, `lookAt`, `overlayAt`, `uiAt`). No keyframe state, no `Math.random`, no wall clock: the same t must give the same pixels and samples on any machine.
- One cue list per film: the set performs it on the real app, the score plays on it. Never time a sound by hand to a picture event that has a cue.
- Never film real people's data. Sets run on made-up demo data (fixtures) with the network cut.
- UI text in a film is the product's own, in the product's language. Cards and slogans are drafts until the owner approves them; record rulings in `docs/lessons.md`.
- The screen is the picture (owner, 2026-12-04): frame poses by content with `fit()` (`engine/framing.ts`) and keep the set (surface, phone edge) under ~5% of any frame; `npm run coverage` must show it.
- Calm camera (owner, 2026-12-06, "too much motion"): hold still, cut where the app cuts, move only when a move earns it; `npm run motion` and `npm run check` hold every film to `TARGETS` in `engine/motion.ts`.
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
npm run motion -- --film hashmrk/pago                   # how fast the camera moves the picture (frame widths/s) vs the targets
npm run listen -- --film hashmrk/pago                   # listening report + spectrogram/lanes picture
npm run score -- --film hashmrk/pago --takes pull=saw --dir audio-b   # render other takes for an A/B
npm run score -- --film hashmrk/pago --mix projects/hashmrk/films/pago/mix-round2.json --dir audio-r2   # round 2's sound on today's cut
npm run card -- --film hashmrk/pago                     # the film's end card, with the saved words, 16:9 + 9:16
npm run render -- --film hashmrk/pago --quality preview --scale 0.5 --draft && npm run encode -- --film hashmrk/pago --preset draft
npm run check                                           # types, framing gate (set ≤ 5%), motion targets, determinism
npx tsx projects/hashmrk/set/desk/open.ts [/dashboard/team/<id>/…]   # the desk set: a settled Escritorio page, every request answered
npm run capture -- --film hashmrk/escritorio            # the desk's UI (starts the stub and next dev itself)
npm run web -- --film hashmrk/escritorio --format 4:5 --name escritorio-4x5 --width 864 --budget 1800 --out out/hashmrk/landing
npm run kit -- --kit projects/hashmrk/landing/kit.json  # every landing film × format → MP4 + WebM + posters + manifest.json
tools/lanes.sh "hashmrk/escritorio 21:9 408" "hashmrk/hero 4:5 192" &   # one render lane; start one per core with the same jobs: they share 48-frame chunks
```

`STUDIO_GPU=1` asks headless Chromium for the machine's GPU (much faster on a workstation); without it, it renders in software (SwiftShader), which is what cloud sessions use.
