# Next session — state and priorities

Written at the end of round 3 (2026-12-06). Read `CLAUDE.md`, then this, then
`docs/lessons.md` (the owner's rulings and what we measured), then
`docs/how-it-works.md`, `docs/studio-guide.md` (what the owner can do
themselves) and `docs/reference-rex.md`.

## The owner's studio (read first)

- **Hosted studio** (round 3, 2026-12-07; the owner couldn't open `npm run studio` from the Claude app): a static build of the studio published as their private claude.ai page, slug `0eedc59c-e4f9-425a-8a62-005f557a417a` (<https://claude.ai/artifact/2qvSQFpn9wwnB3ufbeLced>). Its Save writes the page's database: one document per film, `edits/hashmrk-pago` = `{ film, edits, savedAt }`. **At the start of a session read it** (`db_get`, slug above, path `edits/hashmrk-pago`), and if it is newer than `projects/hashmrk/films/pago/edits.json`, copy `edits` there (that file is theirs), commit, and render what they asked.
- After any change to a film or the studio, rebuild and republish the hosted studio so it matches: `npm run studio:hosted`, copy `dist-hosted/` into the scratchpad (publish_files only attaches files there), leave out unused sounds/fonts, and republish with `publish_files` (slug above, `base_version` from `get_artifact`; remove the old hashed assets). It declares `db`, `user` and `downloads`.
- The local studio (`npm run studio`) is the full version (renders, edits.json in the repo); `docs/studio-guide.md` has both.

## Round 4 (2026-12-07): media for the landing page — state

The owner's ask: the landing page's videos and media, crafted for it, showing the phone app and the desktop app
(«Escritorio»), worked out with the landing session (title «Pasar lista section in app tour», on the owner's computer,
branch `claude/tranche-p-build` of flag-manager, pages «Klubu Landing 32–36»).

- **The landing session never answered.** Two messages (02:06 and 02:16 UTC, send_message, priority next then now)
  sit queued on its side: it is a bridge session on the owner's PC and runs a turn only when its CLI does. Defaults
  were taken (below) and are written into the delivery's README; when it answers, adapt to its slots.
- **The desk set** (`projects/hashmrk/set/desk/`, see how-it-works): apps/web «Escritorio» Inicio on demo data,
  1440 × 900 pt at 2×, night, every request answered. Other desk pages need their reads answered: run
  `desk/serve.ts` + `desk/dev.ts`, then `desk/discover.ts /dashboard/team/<id>/<page>` and answer what it lists.
- **Films** (all loops, `loop: true`, `stillNoise: true`, muted): `hashmrk/escritorio` (14 s desk showcase: Inicio,
  Cobranza, the subpixel macro «70% Recibido $9,775.00», Asistencia, Esta semana), `hashmrk/pago-loop` (pago's
  picture without fade, black, card or sound: 14.8 s, wraps «✓ Nadie atrasado» → «Atrasado $850»),
  `hashmrk/escritorio-hero` and `hashmrk/hero` (8 s seamless hero loops: the desk; the phone's Finanzas). 16:9 and
  4:5 each; all pass `npm run check`.
- **Deliverables**: `npm run kit -- --kit projects/hashmrk/landing/kit.json` → `out/hashmrk/landing/` (MP4 + WebM +
  AVIF/WebP/JPEG posters + manifest.json; budgets in kit.json). Pushed to flag-manager branch `claude/landing-media`
  (from `claude/tranche-p-build` at ac2e3671) in `.planning/design/brand-lab/landing-media/` with a README for the
  landing session, and a preview: a copy of Landing 36 with one new band «Escritorio» and the kit of every file,
  «Klubu Landing · studio media» (slug `01926709-73ad-48b1-8946-27ac27873699`,
  <https://claude.ai/artifact/1CFxq83UNPHi74x1J55Dbv>). A third message to the landing session (priority later) lists
  the branch, the files and the preview.
- The hosted studio was republished with the four new films and the landing MP4s in its Render tab (version
  1796615780-1668). The owner had saved no edits in it (`edits` collection empty at the start and the end).
- **Open for the owner**: the brand (no frame shows one; rename nothing until they rule), the demo club («Halcones
  Flag» in the films vs the page's «TU EQUIPO», whose tour plays «vs Halcones»), the band's Spanish lines (drafts).

## Round 11 (2026-12-10): the owner's notes on round 10 — state

Rulings in lessons.md («Say less, and say it with data»). All in flag-manager `claude/landing-media` (commit 70e33b933,
`proposal-r4b/` and `research-r11/`) and the preview; no film changed (hosted studio still 1796851687-3d16).

- **«La constancia»** (`constancia.js`/`.css`, `?que=constancia` default, `?que=ninguna` removes the section): four
  steps, each «what Klubu shows» + a sourced figure (10 % Rogers & Feller 2018 · 14 % Medina 2021 · 7× Raysmith & Drew
  2016 · 14 studies Drew et al. 2017) + a footnote on the limits. Research notes: `research/r11/README.md`.
- **The tour**: catch phrases and one short line per chapter, one «Unirme a la lista» button; no figure, no paragraphs.
  The films' section line is «Tú, en la computadora. Cada familia, en su teléfono.»
- **Preview** «Klubu Landing · studio proposal (11)», version 1796875553-1ea5. Landing session messaged.
- Checked at 1453 × 576, 1440 × 900, 1280 × 720, 1920 × 1080, 402 × 760, night, reduced motion, the tour's end and replay;
  no page errors. Real-speed recordings sent.
- **Next**: the owner's reaction to the section and the copy; whether to query their own data (attendance vs results,
  anonymised) for a flag-football line; the Spanish lines; films' direction; brand and demo club.

## Round 10 (2026-12-09, evening): the owner's notes on round 9 — state

Notes and rulings in lessons.md («One thing moves at a time»). What changed, all in flag-manager `claude/landing-media`
`.planning/design/brand-lab/landing-media/proposal-r4b/` (commit 8ab43d755) and the preview, except the film:

- **Desk film** (`projects/hashmrk/films/escritorio/film.ts`): `glassRough` 0.05 → 0.6 removed the room's softbox edge
  that lay across Asistencia and Esta semana as a dark wedge. 16:9, 21:9, 4:5 re-rendered (240 frames each, 4 lanes,
  ~14 min), `npm run check` passed, kit within budgets (MP4 3161 / 2419 / 1792 KB). Round 7's frames are in
  `out/hashmrk/escritorio-r7/` for before/after. Hosted studio republished: version 1796851687-3d16.
- **«Tu semana»** (`semana10.js`/`.css`, replaces `semana9.*`): the field, still; one card per day (when · what · how it
  went); a slow entrance once.
- **The tour**: round 7's opening (whole phone at round 7's size) then a 1 s push-in to round 9's size; the figure
  beside the phone holds the chapter's result (`?cifra=fija`, default; `cuenta` = counting); Asistencia framed once and
  ending at the close (no season screen); Finanzas ends on «Pago registrado» (no share sheet, no PDF); the end-of-tour
  stack overflow fixed. Chapters 8.7 / 9.4 / 20.6 s.
- **Preview** «Klubu Landing · studio proposal (10)», version 1796852293-c28d. Landing session messaged.
- Checked at 1453 × 576, 1440 × 900, 1280 × 720, 1920 × 1080, 402 × 760 and reduced motion, no page errors; the tour run
  to its end and replayed; real-speed recordings (laptop 56 s, phone) and the desk film's three cuts sent to the owner.
- **Next**: the owner's reaction; their direction for the films; the receipt PDF (app work, their call) could come back
  as Finanzas' end; the open calls (brand, demo club «Halcones Flag» vs «TU EQUIPO», Spanish lines).

## Round 9 (2026-12-09, later): research, the tour cleaned up, «Tu semana» on the field — state

The owner after round 8's concepts: «I do not want to change many things»; clean up and improve the tour; the films
later, **with their direction** (don't touch them unasked); the yards calendar «wasn't too bad … can still be improved and
thought through»; do it all through research and data (Awwwards, Mobbin, case studies, trending and popular apps' sites).
Round 8's three directions are set aside (no pick). Rulings and findings in lessons.md.

- **Research** (`research/r9/`: tools, the site list, the brief, `analysis.json`): 55 sites captured at 1453 × 576, 48
  analysed by four review passes. Report: «Klubu round 9 research», the owner's private page, slug
  `25237deb-b82e-4e65-b78b-b337c1f07c65` (<https://claude.ai/artifact/5azRyLcThbwWC5gZKLf2dz>), version 1796844142-1601;
  a copy in flag-manager `claude/landing-media` `.planning/design/brand-lab/landing-media/research-r9/`. Screenshots are
  not in git (recapture: `research/r9/README.md`).
- **The tour** (flag-manager `claude/landing-media` `proposal-r4b/`, commit c13460778): fits 1453 × 576 (card 488 px),
  bigger phone cropped by the card's foot with each scene's camera keeping the action in view (app text 6–7 → 9–12 px),
  scenes pause with the bar (round 7's played on off screen) and on a tap, Asistencia ends on «62 % · Saúl Lara · el que
  más falta», Partidos' figure follows the game. Files: tour2.css/js, asis.js, page.js (CRLF kept; diffs against Landing
  36 regenerated).
- **«Tu semana» on the field** (`semana9.js`/`.css`, `?que=campo`, the default): the week as a drive to Saturday's end
  zone, a yellow «Hoy» line crossing it in 9 s, cards turning plan → result, «Ayer · Hoy · Mañana», fits the window; a tap
  pauses/replays; phones: lengthwise. `?que=preguntas` (round 7), `?que=yardas` (round 6).
- **Preview** «Klubu Landing · studio proposal (9)» (slug `01926709-73ad-48b1-8946-27ac27873699`), version
  1796844207-8d0c. Hosted studio unchanged (no film changed): version 1796773687-44c5. Landing session messaged.
- Real-speed recordings (laptop 55 s, phone) were sent to the owner; checked at 1453 × 576, 1440 × 900, 1920 × 1080 and
  402 × 760 with no page errors.
- **Next**: the owner's reaction to the tour and the field; their direction for the films (questions asked: which film,
  the grade, one loop per chapter or one film, device or screen only); the open calls (brand, demo club «Halcones Flag» vs
  «TU EQUIPO», Spanish lines). Round 8's sketches stay on `claude/r8-concepts` if a film direction picks from them.

## Round 8 (2026-12-09): concepts, waiting for the owner's pick — state

The owner on round 7: «I honestly did not like the changes made» — **not premium, slow or static** (all of round 7's
changes; see lessons.md). They chose **concepts first**: directions as sketches, then build only the one they pick.
Their written round 7 notes never arrived (the brief's placeholder was left in); this is the whole review.

- **The board**: «Klubu round 8 directions», their private claude.ai page, slug `c92d3e49-c1ce-4214-9f99-278aef20cfab`
  (<https://claude.ai/artifact/Rqr2cqTC3g7bk1icJYw7er>), version 1796840606-88d6. A copy of its files is in flag-manager
  `claude/landing-media` (8b4acf78e), `.planning/design/brand-lab/landing-media/concepts-r8/`. It shows the measured problem (round
  7's holds; the grey black, 49/255 → 22), what is fixed whichever they pick, and three directions, each on the family
  film (a 1280 × 720 motion sketch at final quality) and on the page's two changed parts (live mock-ups of the tour
  and «Tu semana»):
  - **A «Ritmo»**: same story and framing, cut to the beat (7.25 s), the night grade; tour on its green card with the
    whole phone and a CSS camera that follows each change; «Tu semana» one question at a time.
  - **B «Objeto»**: the phone as a lit object in a dark studio for ~3 s, then dives into the screen (8 s); needs the
    round 2 «set under 5 %» ruling relaxed for those shots; tour in a dark studio with the proof lifted off the
    screen; «Tu semana» four answers in depth.
  - **C «Titulares»**: macros only, a new one every ~0.6 s (7 s, 11 shots); the tour's figure as a 228 px headline;
    «Tu semana» question in large type, the app's figure as the answer.
  - Recommended: A for the page, with B's two object shots in the films.
  - Common to all: «Tu semana» answered by real crops of the family capture (night), all four questions from the
    family («¿A qué hora es el partido…?», «¿Cuánto debo, y para cuándo?», «¿Ya te llegó mi transferencia?»,
    «¿Cuántas prácticas ha faltado Sofía?»). That brings «Halcones Flag» and Sofía onto the page (the demo-club call).
- **The sketches' code**: studio branch `claude/r8-concepts` (not main: B fails the 5 % set gate on purpose, and CI
  runs `npm run check` on main). `projects/hashmrk/films/r8{a,b,c}-familia/`, shared pieces in `r8a-familia/kit.ts`
  (a clock over the capture, the night grade `nightLook`, measured boxes on the family capture, object poses). Rendered
  with `--quality final --scale 0.6667 --draft` (1280 × 720, ~3.7 s/frame in three lanes, ~11 min for all three).
  Motion: A mean 0.17 / max 1.55 / moving 39 %, 3 cuts; B 0.15 / 1.89 / 54 %, set > 5 % for 3.5 s (the object
  shots); C 0.07 / 0.16 / 58 %, 10 cuts, macro drift 0.16 (just over 0.15).
- The tour mock-ups use screenshots of the page's own tour scenes (asis.js, day theme), taken while it played.
- **Nothing real changed**: no film in `films/` was touched, the kit, the preview (version 1796773569-b97f) and the
  hosted studio (1796773687-44c5) are round 7's. The hosted studio's `edits` collection was empty.
- The landing session was told (send_message, priority later): round 7 not liked, hold off integrating it, the board's
  link and folder, the two things that touch its page (the tour fitting 1453 × 576; «Tu semana» on real crops).
- **Next**: when the owner picks, build it on main for real: every cut (16:9, 21:9, 4:5) of the family and desk films
  with the night grade and the new pace (and B's object shots if chosen: then ask whether the 5 % gate gets a per-film
  exception), the tour's two chapters and «Tu semana» in the proposal copy, the kit, the preview, the hosted studio,
  the landing session told.

## Round 7 (2026-12-08): the owner's notes on round 6 — state

The owner («Much better»): the phone film on the family's side; no transition over the film; no pause button; the
scanner chapter and the «Tu semana» calendar-on-a-field disliked; no made-up receipt. Rulings in lessons.md.

- **Family mode on the set** (`set/family.ts`, `openFamilySet`; selectors in `set/script.md`): the app signed in as
  Laura Ramírez (Sofía's mother), after the coach film's R-0113, with a calendar (practices, Saturday's game vs Pumas
  asking for RSVP, past results and stat lines), her attendance (88 %, 15 de 17) and her money. `family-walk.ts`
  screenshots every family screen; 0 unanswered requests; the coach set is byte-identical.
- **`films/familia`** (10.7 s landing loop, studio light, cuts 16:9 / 21:9 / 4:5, checks pass): Saturday's game «sin
  confirmar» → the game's page → «Asistirá» → Balance (Pendiente $850.00, R-0113) → its receipt, held in macro; wraps
  on a cut. `uiAt` skips the Balance tab's one empty frame. In `landing/kit.json` (familia-*); the reel's phone tab.
- **The desk film** lost its dissolve (re-rendered, all three cuts).
- **The landing proposal** (flag-manager `claude/landing-media`, `proposal-r4b/`; preview «Klubu Landing · studio
  proposal», slug `01926709-73ad-48b1-8946-27ac27873699`): no pause buttons (the reel pauses on a tap); Asistencia is
  the roll's outcome (`asis.js` mode `pase`); Finanzas shows the real receipt PDF (rendered with apps/web's
  `ReceiptDocument` by a scratch script, see lessons → Real artifacts; the footer's HASHMRK mark left out of the picture
  until the brand ruling); «Tu semana» is the week's questions (`semana.js/css`). Old versions behind `?asistencia=escaner`
  and `?que=yardas|agenda`.
- Delivered: flag-manager `claude/landing-media` at 57aff664 (media + proposal); the preview republished (version
  1796773569-b97f); the hosted studio republished with familia (version 1796773687-44c5); the landing session messaged.

## Round 6 (2026-12-08): purpose, physical light, the tour's chapters — state

The owner on round 5: the light was «a simple ray sitting there, no physics at all»; the tour's game creation «a simple
tap and too quick» with a poor jump to the score; «Registrar pago» ended on «Compartir PDF» showing nothing; and, most
of all, «I want things to have a purpose … WHY? To what end? What problem are we solving?». Done:
- **Purpose brief** (`PURPOSE.md` on flag-manager `claude/landing-media`, proposal-r4b/; also at the top of the preview):
  who watches, what hurts, the promise, the proof, the beats and the real-feature check for each chapter and film.
- **Light**: image-based (`engine/studio-env.ts`, Look.studio): a room of softboxes prefiltered by PMREM, GGX/split-sum
  on the glass and a metal frame, curved glass edge. Measured choices in lessons.md («Physical light (round 6)»).
- **Tour chapters** (the landing session's asis.js, in the studio's proposal copy): Finanzas pays the late $900 and
  shows the share sheet and the receipt («Sin saldo atrasado»); Partidos makes each choice (sheet, calendar, wheels,
  «Fin» fills itself) and lets the week pass with confirmations before the score. Checked at three sizes + reduced motion.
- **Films** relit; escritorio's macro is now «Pendiente $4,275.00 · 4 jugadores sin pagar». Kit re-encoded.
- **Open**: the reel's second film (the phone's payment repeats chapter 02: keep only the desk, or a family-side film
  later), the tour's behaviour on a computer, the Spanish lines, the demo club, the brand.

## Round 5 (2026-12-07): pace and light — state

The owner (with a screen recording of Revolut's cards section): the desk and phone films «too slow … out of pace»
with the page and the company; premium through pace and lighting; the rest of the approach is liked. Done:
- **Engine**: a softbox (`Look.sheen`, `Look.rim`; studio sliders «Softbox in the glass ×», «in the edge ×»),
  dissolves (`ShotSpec.dissolve`, rendered as two layers mixed before bloom; the Shots panel edits them), a `snap`
  ease, `Film.cutsAt` for retimed films. Films without them render byte-identical.
- **escritorio** 10 s (snap glides, drifting holds, a 0.4 s dissolve macro → Asistencia, softbox); **pago-loop**
  9.5 s on its own clock over pago's time (app motion at ~1×, holds faster; its shots are edited in pago; softbox).
  Motion and coverage pass with each film's own targets.
- Kit re-encoded (same names; lower CRF than 4b, all under budget); the preview «Klubu Landing · studio proposal (5)»
  (version 1796683590-7d74) and `claude/landing-media` (af96788b) carry them; the hosted studio is version
  1796683655-1197. The hero loops are unchanged (no softbox yet: the owner hasn't asked; they are not on the page).
- Render: `tools/lanes.sh` × 4 from a snapshot worktree (`/home/user/studio-r5`), ~40 min for the six cuts.

## Round 4b (2026-12-07): the owner's review of round 4 — state

The owner: «you took too literally the too much movement … I would like a little bit more»; the phone film (pago)
is liked better; the desktop film's frames and screens are liked but its transitions are «flat and sudden». Three
notes on Landing 36 for the landing session: the grain «too pixelated», the scroll-tied tour «a whole different
approach», the desktop films «don't even fill the screen … cropped». Done:

- **Films**: `escritorio` glides with no cut (17 s, seamless loop), its own motion targets (`Film.motion`); the hero
  loops orbit about twice as wide; a **21:9** format (2240 × 960) for short wide windows, and `Film.formats` (what
  `npm run check` gates). Numbers in lessons.md («Motion (round 4b)»). `pago-loop` unchanged except its 21:9 framing.
- **Kit**: 10 films in `out/hashmrk/landing/` (escritorio and pago in 21:9 / 16:9 / 4:5, the hero loops in 16:9 / 4:5),
  all under budget; `tools/web.ts` predicts the CRF (2–4 encodes a file).
- **Landing proposal** (the landing session still had not run a turn): built in a copy of Landing 36 — the tour on a
  computer plays by its own clock while in view (tabs, bars, pause; `tour2.js/.css`), the grain drawn at the screen's
  pixels, and a reel showing one film at a time, whole, sized to the window and cut for it (`media.js/.css`).
  Preview: «Klubu Landing · studio proposal (4b)» (slug `01926709-73ad-48b1-8946-27ac27873699`,
  <https://claude.ai/artifact/1CFxq83UNPHi74x1J55Dbv>). Pushed to flag-manager `claude/landing-media` (a6b7a252):
  the media at `.planning/design/brand-lab/landing-media/`, the proposal in its `proposal-r4b/` (README, files,
  CRLF-preserving diffs of page.js and page.html). A fifth message to the landing session says so.
- Hosted studio republished (version 1796676655-9910) with the new films, the 21:9 format and the kit's MP4s. No
  owner edits saved in it (`edits` empty).
- **Open for the owner**: whether the tour's new behaviour replaces their 4 Dec «Libre on the computer»; the reel's
  Spanish lines; the demo club; the brand.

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

0. **Round 4/4b follow-ups** (2026-12-07): the landing session's answer to the proposal (its slots may differ from the defaults: re-cut
   with `npm run kit`, frames are in `out/`, not in git; a fresh session re-renders them: about 75 min for all ten in four
   chunk-sharing lanes, see lessons.md); the owner's calls on the brand, the demo club and the band's Spanish lines; then the desk's other
   pages (Finanzas, Asistencia: answer their reads with `desk/discover.ts`) and a desk action film (Registrar pago on
   the desk, the Cobranza figures changing after it), which needs the pay dialog's server actions answered.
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
