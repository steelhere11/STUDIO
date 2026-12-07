# Next session — state and priorities

Written at the end of round 3 (2026-12-06). Read `CLAUDE.md`, then this, then
`docs/lessons.md` (the owner's rulings and what we measured), then
`docs/how-it-works.md`, `docs/studio-guide.md` (what the owner can do
themselves) and `docs/reference-rex.md`.

## The owner's studio (read first)

- **Hosted studio** (round 3, 2026-12-07; the owner couldn't open `npm run studio` from the Claude app): a static build of the studio published as their private claude.ai page, slug `0eedc59c-e4f9-425a-8a62-005f557a417a` (<https://claude.ai/artifact/2qvSQFpn9wwnB3ufbeLced>). Its Save writes the page's database: one document per film, `edits/hashmrk-pago` = `{ film, edits, savedAt }`. **At the start of a session read it** (`db_get`, slug above, path `edits/hashmrk-pago`), and if it is newer than `projects/hashmrk/films/pago/edits.json`, copy `edits` there (that file is theirs), commit, and render what they asked.
- After any change to a film or the studio, rebuild and republish the hosted studio so it matches: `npm run studio:hosted`, copy `dist-hosted/` into the scratchpad (publish_files only attaches files there), leave out unused sounds/fonts, and republish with `publish_files` (slug above, `base_version` from `get_artifact`; remove the old hashed assets). It declares `db`, `user` and `downloads`.
- The local studio (`npm run studio`) is the full version (renders, edits.json in the repo); `docs/studio-guide.md` has both.

## Next job (owner, 2026-12-07): media for the landing page

Make the landing page's videos and media with the studio, crafted for it, showing the **phone app** (apps/native, the set we have) and the **desktop app** (apps/web, «Escritorio»: a new set, like the receipt set in `projects/hashmrk/set/receipt/`, and a desktop screen on the stage). Work together with the landing-page session (title «Pasar lista section in app tour», on the owner's computer, branch `claude/tranche-p-build` of flag-manager; its pages are the «Klubu Landing 32–36» artifacts): ask it what each slot needs (where on the page, aspect, length, loop or not, poster, reduced-motion, weight budget, light or dark) before making anything, and agree how files reach it. The brand on the landing page may now be Klubu (klubu.app): confirm with the landing session and the owner before renaming anything.

## Who and what

- The owner wants a reusable, state-of-the-art system for product videos: social teasers (16:9, 9:16), landing-page hero loops, product films. It must keep improving across rounds and projects. Quality matters more than speed; their time matters too: decide sensible defaults yourself, and ask only what only they can answer.
- **They edit films themselves now** (2026-12-06): the studio is their editor and `projects/<p>/films/<f>/edits.json` is theirs. Before changing a film, read its edits.json; keep their choices; never overwrite it without asking.
- Reference: Alasdair Monk's Rex trailer (`docs/reference-rex.md`). Second reference: a product video with tilted UI cards, shallow focus, grain, colour only on small icons.
- First client: **HASHMRK** (repo `steelhere11/flag-manager`, Expo app in `apps/native`, web app in `apps/web`, Spanish es-MX UI, night look). Do not change flag-manager for film work; the set runs its web export.
- The owner's machine is an **HP ZBook 15 G5 (Windows)**. The studio must run there (Chrome); `STUDIO_GPU=1` renders on its GPU. Setup steps: `docs/studio-guide.md`. Nothing in the studio has been run on Windows yet: if they hit a problem there, that's the first thing to fix.

## Round 3 (2026-12-06)

The owner's notes on round 2: too much motion; «Cobra sin perseguir a nadie.» out as wording, message right; sound too high-pitched and dramatic. Their full note form came back with likes, dislikes, slogan, «klubu.app», length, night look and receipt page **blank**. Mid-session they asked to make their own changes in the studio. Done:

- **Calmer picture** (`engine/shots.ts`): the camera is a shot list; pago 16:9 mean 0.05 frame widths/s (round 2: 0.83), fastest 0.95 (3.7), moving 12% (77%); 9:16 0.04 / 0.63 / 14%. Screen 97%, no frame over 5% set. Subpixel macro kept on «Atrasado $850»; the receipt rides up and is read; the end is «Pendiente $3,425 · ✓ Nadie atrasado». 1:1 and 4:5 reframe from the same lists and pass both gates. `npm run check` gates motion (`TARGETS` in `engine/motion.ts`) and runs in GitHub Actions on every push.
- **Calmer, lower sound** (calm takes first, round 2's kept): −16.1 LUFS, −1.8 dBTP, centroid 845 Hz (round 2: 2.3 kHz), phone loss 3.0 LU, every event leads. Round 2's mix on the new cut: `mix-round2.json` → `out/hashmrk/pago/audio-r2`.
- **Slogan** default «Tú entrena. Las cuotas, al día.»; «klubu.app» kept; 18.5 s kept (black 15.4, card 15.95).
- **The studio is the editor**: edits.json (Save, Revert, Undo, Before/after), Look, Shots (per format; sliders or drag the picture; live motion and set readouts; shots lane: drag a cut), Mixer (faders, takes, tone, room per track, live spectrum; saved), Card (slogan, URL, render), Render (card, score, draft, review, finals as jobs; deliveries play in place). The UI capture is in git (`projects/hashmrk/films/pago/ui`), so a fresh clone works without flag-manager.
- Deliverables (not in git; `out/`): pago 16:9 and 9:16 review copies, masters and social cuts; the sound A/B (round 3 vs round 2, same cut) as M4A and as a 16:9 review copy with round 2's sound. Round 2's deliverables are in `out/hashmrk/pago/deliver/round2/`.

## To rebuild everything in a fresh cloud session

```bash
cd /home/user/studio && npm install                    # the UI capture is in git: no flag-manager needed to render
npm run score -- --film hashmrk/pago && npm run listen -- --film hashmrk/pago
npm run score -- --film hashmrk/pago --mix projects/hashmrk/films/pago/mix-round2.json --dir audio-r2
npm run card -- --film hashmrk/pago --format all
npm run render -- --film hashmrk/pago                  # ~33 min in software; 16:9 and 9:16 can run side by side (each uses ~1 core)
npm run render -- --film hashmrk/pago --format 9:16
npm run render -- --film hashmrk/hero                  # ~14 min
npm run encode -- --film hashmrk/pago --preset review   # also: master (default), social; --format 9:16
npm run encode -- --film hashmrk/pago --preset review --audio audio-r2 --tag sound-r2
npm run encode -- --film hashmrk/hero --preset hero --from 0 --to 8
npm run check                                          # types, framing, motion, determinism
```

A new capture (only when the app's actions change) needs flag-manager beside the studio: `cd /home/user/flag-manager && npm ci`, then `npm run hashmrk:web` and `npm run capture -- --film hashmrk/pago` (writes `projects/hashmrk/films/pago/ui` and `layout.json`; commit both).

Iterate with `npm run sheet -- --film <id> --every 0.5 [--format 9:16]`, `npm run motion` and `npm run coverage` before any final render. Render long jobs from a snapshot (`git worktree add ../studio-render HEAD`, link `out` and `node_modules`) so edits can't reach the frames.

## Open items, in priority order

1. **The owner's notes on round 3**, and the rulings still open: the slogan (default taken), «klubu.app», 18.5 s, night look, the sound A/B (round 3 calm vs round 2), and whether the calmer picture is calm enough or now too still. Record every ruling in `docs/lessons.md`; check `edits.json` for what they changed themselves.
2. **Windows**: the studio and its render jobs on the ZBook (npm via shell, ffmpeg on PATH, Playwright's Chromium, `STUDIO_GPU=1`). Fix whatever they hit.
3. **The family's receipt** (round 2 ask: "our receipt"): see "The family's receipt" below for the set's state. Then: cut to it after «Listo», or its own film (family view) — ask the owner which.
4. **Studio**: draw the framed boxes (`fit()` ROIs) over the viewport; per-film panels; edit the app's beats (needs a capture job, so flag-manager on the machine); duplicate a film to try a variant.
5. **Sound**: ducking the bed under the ticks was not needed in round 3 (the ticks lead by 7–12 dB over a calm bed; ducking would pump it). A room-shape control (reverb length) in the mixer needs a re-render of the returns.
6. **More films**: attendance QR scan (the scan sounds), family view, coach «+»; a landing-page integration of the hero loop in `apps/web` (a flag-manager task: poster for `prefers-reduced-motion`).
7. **Other projects**: a twin path for products without a web build (HTML twin checked by pixel diff against screenshots).

## The family's receipt

The set works (round 3, `projects/hashmrk/set/receipt/`, `npm run hashmrk:receipt`): the real `apps/web` receipt page (`/receipts/film0013token`) in `next dev`, its Supabase pointed at a local stub that answers the page's five reads from fixtures built by replaying the coach's record-payment on the native set's DEMO data (R-0113, Sofía, $850.00, Transferencia, Cuota de septiembre), Google Fonts answered from the product's own font files, the clock frozen, night theme, 393 pt at 3×. Two runs give byte-identical PNGs; nothing in flag-manager is edited (it writes the usual gitignored `apps/web/.next`). Screenshots: `scratch/receipt/` (regenerate with the command). The page is 393 × 961 pt (109 pt below the first screen).

Left: a capture script (the page is static once loaded: one frame, or a scroll as a function of t), the PDF route (not answered yet), and the owner's call on where it goes. Differences to know: the web receipt uses the web app's older card style, not the native kit's night cards; its header says «Hashmark» (hardcoded in the product); no club logo in DEMO.

## How to work

- The owner sees only your final message (focus mode): put what you did, what you found, what you decided and what's next there.
- Look at every output: render stills and read them; read the score's numbers, its listening report and picture, and the stems. Never claim a look or a sound works without checking it.
- Long renders: run them in the background and keep working; use a subagent for independent work.
- Commit to this repo as you go and push `main` to `steelhere11/STUDIO` (attach it with `add_repo`, owner `steelhere11`, repo `studio`, push access; it may already be checked out at `/home/user/Studio`).
