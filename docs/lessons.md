# Lessons and rulings

The studio's memory. Read before making a film; add to it after every round
(newest first within each section). A ruling is the owner's word; a lesson is
something we measured or learned the hard way.

## Owner rulings

- 2026-12-07 (round 4 brief) — **Landing-page media**: hero loops and short showcases of the phone app (apps/native, the set we have) and the desktop app (apps/web, «Escritorio», a new set run like the receipt set, on a desktop screen on the stage), crafted for the landing page; delivered as **MP4 H.264 and WebM VP9, muted for loops, a poster for each**, within the landing session's budgets. Work it out with the landing session (its branch `claude/tranche-p-build`; never edit its files or push there: media go on our own branch, only in the folder it names). **All film code in the studio repo; flag-manager's app code untouched.**
- 2026-12-07 — **Brand: rename nothing until the owner rules.** The landing page may say Klubu (klubu.app) instead of HASHMRK; check with the landing session and the owner. Until then no frame shows a brand (the desk shows the club's own name; the landing loops have no end card).
- 2026-12-07 — **Night look is a ruling now** (listed among "my rulings" with the screen is the picture, a calm camera, the subpixel macros, the app's own Spanish UI, demo data only, nothing that promises a feature the app doesn't have). It holds on a Día (light) landing page too: the films sit in their own dark frames.
- 2026-12-07 — **Quality bar: keep or raise round 3's.** Look at every changed frame (sheet, then full-resolution stills), check each file's size and how it loops, look at each video inside the landing page before calling it done; after any film change rebuild and republish the hosted studio; record every ruling here.
- 2026-12-07 — "I can't see the editor. Install it or whatever needs to be done to work." The studio runs on a dev server (`npm run studio`, localhost), which a cloud session can't show them, and their computer's folders aren't open to cloud sessions. So the studio is now also **a hosted page** (their private claude.ai artifact): same code, built static (`npm run studio:hosted`), edits saved to the page's database where Claude reads them, the end card drawn live, renders left to Claude or the local studio. Lesson: whatever the owner is meant to use must open from the Claude app with one link; a local tool comes second.
- 2026-12-06 (during round 3) — **The owner wants to make their own changes to the videos in the studio** (their words: "I want to be able to use the studio to make my own changes to the videos etc."). The studio stops being a viewer with copy-as-JSON and becomes the editor: every change is saved as data in the repo (`projects/<p>/films/<f>/edits.json`), the CLIs and renders read the same file, and renders start from the studio. Their machine is the ZBook (Windows, Chrome).
- 2026-12-06 (round 3 brief) — Round 3 asked for: a calmer picture in 16:9 and 9:16 (measured by `npm run motion`, gated in `npm run check`) that keeps the screen filling the frame, the subpixel macros and the receipt; a calmer, lower sound as new takes (round 2's kept for the A/B); a new end-card slogan; new renders and review copies. The note form they sent had "What I liked", "What I didn't like", the slogan, «klubu.app», length, night look and the family's receipt page **left blank** (still the form's placeholders), so the three first-pass notes below are all the review there is. Taken as defaults until they rule (each changeable in the studio): slogan «Tú entrena. Las cuotas, al día.» (one of the drafts), «klubu.app» kept, 18.5 s kept, night look kept, no family receipt page in the film yet.
- 2026-12-06 (round 2 review, first pass; they will rewatch and send fuller likes and dislikes) — **Too much motion** in the 16:9 cut (`hashmrk-pago-16x9-review.mp4`). Measured by `npm run motion`: the camera moves the picture 77% of the time (mean 0.83 frame widths per second; the macro drifts alone run 0.45 at the opening and 1.1 at the ending; the re-framings peak at 3.7). Round 3 brings it down (targets in `docs/next-session.md`).
- 2026-12-06 — **«Cobra sin perseguir a nadie.» is out as wording; the direction is right** (collecting without chasing anyone). New wording to choose: drafts in "Waiting for a ruling".
- 2026-12-06 — **The sound is too high-pitched and too dramatic.** Round 2 moved the score up for phone speakers (centroid ~760 Hz → ~2.3 kHz, bells at D5–D6, a 6.5 kHz shimmer, a riser, long reverb sends): the owner hears that as shrill and over-dramatic. Lower and calmer it is; phone translation must come from the low mids, not the highs.
- 2026-12-04 (round 2) — Seen: the opening of «Registrar un pago». **Keep the display's subpixels in macro**: the owner likes seeing the phone's pixels.
- 2026-12-04 (round 2) — **Show much less of the 3D set**: the surface the phone lies on and the phone's edge should rarely be on screen. The screen is the picture; the phone is a frame we glimpse at most. Their biggest note. Measured per frame by `npm run coverage` (see Lessons → Camera).
- 2026-12-04 (round 2) — **Show the receipt and other parts of the product** (their words: "maybe we could also show our receipt or other things").
- 2026-12-04 (round 2) — No notes yet on sound, the end card (slogan, «klubu.app»), length or the night look: those stay drafts (below).
- 2026-12-04 — First film: **registering a payment** (HASHMRK). On-screen text in **Spanish** (the app's own es-MX UI).
- 2026-12-06 — The repo is **`steelhere11/STUDIO`** on GitHub (private), with the Claude GitHub App given access; `main` is pushed.
- 2026-12-04 — The system lives in its own private repo, **Studio**, for HASHMRK and other projects.
- 2026-12-04 — Owner's machine: **HP ZBook 15 G5** (Windows, no Apple Silicon). The studio runs there in Chrome; heavy renders can run there with `STUDIO_GPU=1` or in a cloud session in software.
- 2026-12-04 — References: Alasdair Monk's Rex trailer (`docs/reference-rex.md`) and a product video with tilted UI cards, shallow focus, grain and colour only on small icons (source unknown).

## Waiting for a ruling (drafts in the films)

- End card slogan: same message as «Cobra sin perseguir a nadie.» (rejected wording), new words. Round 3 ships **«Tú entrena. Las cuotas, al día.»** as the default (the owner's note form left the pick blank); the others stay one click away in the studio's Card tab: «Cobrar ya no es perseguir.» · «Menos perseguir, más jugar.» · «Nadie atrasado.» (the film's own last words, from the app) · «Cobra tranquilo.» (None promises a feature the app may not have.)
- The URL «klubu.app» on the card: kept by default, no ruling (the Card tab can drop it).
- Film length: pago is **18.5 s**; round 3 moved black to 15.4 s and the card to 15.95 s so the answer holds longer. Pacing; night look vs day look; 24 fps.
- Round 3's picture: calmer (a shot list: holds and cuts, one ride with the receipt, one slow read down it); the opening macro now holds the whole «Atrasado $850» (subpixels still visible, finer than round 2's); the end is a close-up of «Pendiente $3,425 · ✓ Nadie atrasado» (16:9) and the macro of the same in 9:16; the hero's medium shot and round 2's tight ending macro were dropped.
- Round 3's sound (calm takes) against round 2's (`mix-round2.json`, same cut): sent as an A/B.
- Round 2's cut of pago: the camera never leaves the screen; the receipt read in two framings (16:9) or whole (9:16); «Listo» then the after-state (her R-0113 row, Pendiente $3,425, Atrasados 0); the ending macro on «✓ Nadie atrasado» answering the opening's red «Atrasado».
- Round 2's sound: heard by the owner (too high, too dramatic, see rulings). Whether they compared the A/B files (round 1's voices vs round 2's on the same cut) is not known yet.
- Whether to show the button's busy spinner before the receipt (the set answers instantly; hold the route to film it).
- Whether to film the receipt the family gets (the public page `/receipts/<token>` or the PDF from `/api/receipts/<id>/pdf`, both in `apps/web`): needs a second set (the web app with fixtures).

## Lessons

### The set (real app, demo data)
- The desk (round 4, `projects/hashmrk/set/desk/`): the web app's signed-in pages verify the session themselves, twice: the proxy's `getClaims()` and the layout's jose `jwtVerify` against `<supabase>/auth/v1/.well-known/jwks.json` (issuer `<supabase>/auth/v1`, audience `authenticated`). An HS256 token only gets past the first. The set signs a real ES256 token with a throwaway key it publishes as the stub's JWKS, in the `@supabase/ssr` cookie (`sb-127-auth-token`, `base64-` + base64url JSON, chunked at 3180).
- The desk computes "today" on the SERVER (the week, what is due, late money), where Playwright's clock does not reach: `clock.cjs` (NODE_OPTIONS=--require) shifts the server's Date to the set's moment and lets it flow. Next's proxy runs in a sandbox that copies the global's OWN properties: a `class extends Date` loses `Date.parse`/`Date.UTC` there unless they are defined on it. The browser's clock (installed and paused) must sit on the same instant or the page fails hydration (a date line rendered on the server differs from the client's).
- Every desk page is a fan of reads (Inicio: 25 requests, 9 RPCs). Faster than reading code first: run the page against a stub that refuses and logs everything (`desk/serve.ts` reloads the fixtures on each change, `desk/discover.ts` prints what was refused), then answer each from one club model (`desk/club.ts`) derived from the native set's books, so the desk's Pendiente ($4,275) is the phone film's opening figure. A small PostgREST (`desk/postgrest.ts`: eq/neq/in/is/gt/gte/lt/lte/like/ilike/cs/ov, flat or/and, order, limit, single, count) answers plain table reads; an `or=` it cannot read faithfully is refused, never guessed.
- Next's dev overlay pins an «N Issues» badge on any console error: hide `nextjs-portal` in the capture (an init script as a string: tsx wraps a named function in a `__name` helper the page lacks).
- A server-rendered page (the family's receipt, `apps/web`) can't be fed by Playwright routes: run the real Next app with its Supabase URL pointed at a local stub that answers each PostgREST read from fixtures and refuses (and logs) everything else. Build the fixtures by replaying the product's own action on the native set's data, so ids, folios and balances agree with the coach's screens. Google Fonts at compile time: `NEXT_FONT_GOOGLE_MOCKED_RESPONSES` with the exact URLs Next builds, served from the product's own font files. `next dev` writes `AGENTS.md` when it sees a coding agent's env vars and shows an upgrade badge unless `CI=1`: strip both.
- Playwright's clock must be **installed and paused** before the page loads, and stepped with the set's `run()` (which waits for the network and fonts after each slice). Anything else drifts and frames stop repeating.
- The web app's screen changes are **cuts** (no push animation on web). Let the camera move across a cut so it reads as one shot.
- HASHMRK refuses to tick a charge before an amount: type first, then tick. While the amount field is focused it shows the raw «850»; it formats to «$850.00» on blur (the tick blurs it).
- The «Pago registrado» receipt only appears when the flow starts from Finanzas (a cold link to the form returns to Inicio).
- `layout.json` keeps `name` (where an element was first seen) and `name.rest` (where it was last seen: a rising sheet at rest). Text probes by regex can match later screens (`/^Atrasado/` also matches «Atrasados»): aim at `name`, not `name.rest`, for anything that changes.

### Motion (round 3)
- Round 3's pago: 16:9 mean 0.05 frame widths/s (round 2: 0.83), fastest re-framing 0.95 (3.7), moving 12% of the time (77%), 6 cuts, macro creep 0.01; 9:16 mean 0.04, fastest 0.63, moving 14%, 4 cuts. Coverage unchanged: 97% screen, no frame over 5% set. Got there with a shot list: cut where the app cuts (bloom, player step, form) and on the September tick; ride the receipt up (1 s, smoother) and read down it (1.1 s); the app's own motion (the bloom, the receipt rising, the sheet dropping) plays in still frames.
- A cut between two near-identical framings is a jump cut and reads as a jerk: `motion` flags it as a fast move (5.6 fw/s when 9:16's «Monto» and form framings were both "the whole screen"). Make the two framings clearly different (9:16 «Monto» became a close crop) or glide between them.
- `motion` takes cuts from the shot list (a shot with no glide), not from a speed threshold: at an app cut a small camera jump is invisible in the new screen.
- In portrait, `fit` stops most medium boxes at "the whole screen" (target at the screen's centre, 750–850 pt away): those poses are all the same frame. Crop narrower than the screen's width to get a real close-up.
- A whole form in one 9:16 frame needs a longer lens (55 mm) and a higher camera (66°): at 42 mm and 64° the near rows' ends ran off both edges.
- The end: a macro on «✓ Nadie atrasado» alone sliced the hero's big «$3,425» in half at the frame's top; holding both (Pendiente $3,425 and the line) reads as the answer. A 0.95 s medium shot of the hero before it said the same thing: dropped.

### Motion (round 2 review)
- `npm run motion` measures how fast the picture moves (frame widths per second, from nine screen points projected a frame apart). Round 2's pago 16:9: mean 0.83, p90 1.49, moving 77% of the time, 9 moves (the camera cut at the player step counts as one and reads as a 41 fw/s spike); 9:16 mean 0.91. The hero loop: 0.015, never visibly moving, and nobody complained about it.
- In macro, a small drift is a big motion: the opening's 44 pt pan over 2.4 s at 54 pt away is 0.45 frame widths per second; the ending macro's is 1.1. Drift in macro must be tiny (a few pt per second) or replaced by a focus pull.

### Framing: the screen is the picture (round 2)
- Measure it: `npm run coverage` (and the sheet's `screen NN` label) gives the share of each frame that is display, bezel, side and surface. Round 1's pago: mean 71% screen, 10.5 s of frames with more than 5% set, 80% set at the pull back. Round 2: 98% (16:9) / 97% (9:16), no frame over 5%.
- In 16:9 a frame that sees only screen is at most ~350 of the screen's 393 pt wide (~410 pt away on 42 mm). UI rows run edge to edge (16 pt gutters), so a full-width row cannot fit with margin inside the screen: give the set a budget (`fit(..., { maxSet: 0.04 })`) and sink it to black with `look.set` (0.15). On the night UI the screen's edge then vanishes: what shows past it is black, like the UI's own background.
- Frame by content, not by numbers: `fit()` takes a box on the screen and the angles and returns target + distance (`engine/framing.ts`). When the budget stops the camera short, the crop is chosen by how much of the box's AREA stays in frame; scoring only its edges made it slide to the screen's middle and lose the subject (the hero card).
- Portrait (9:16): a frame holding the screen's width is ~700 pt tall, so forms and the whole receipt fit. Stand nearly square to the screen (azimuth and roll ≈ 0, elevation 63–65°): the diagonal that reads well in 16:9 costs a narrow frame both ends of every row.
- Cut the camera where the app cuts (the player step): with no motion blur in the engine, a whip across a cut strobes. A move of no length in `moves` is a cut.
- A camera that rides the UI reads as motivated: drop to «Registrar pago», then rise with the receipt as it rises; hold where «Listo» will uncover her new row.

### Camera (16:9, 393 × 852 pt screen)
- Macro on 12–15 pt text: distance 54–60 pt, 50 mm, blur 0.07 — the subpixels read clearly.
- Big figures (the 44 pt amount): distance ~250 pt; closer crops the digits.
- Whole phone with margin: distance ~1,420 pt, 33 mm, azimuth −16°, elevation 57°, aim ~60 pt below the screen's centre (the near end looks bigger).
- One film back (short side 20.25 mm) for every aspect keeps a subject the same share of the frame's short side in 16:9, 9:16 and 1:1.

### Look
- Keep the cover glass dim (base reflectance ~0.001): more lifts the UI's blacks to grey and flattens night-mode cards against their background.
- Bezel specular must be tight (power ~140, ×0.08) or the phone gets a white outline in wides.

### Score
- Round 3 (calm takes): −16.1 LUFS, −1.8 dBTP, centroid 845 Hz (round 2: 2.3 kHz), phone-band loss 3.0 LU (round 2: 1.4; round 1: 5.3), side −11 dB / correlation 0.52, every cue and marker led by its own event. What it took: pads voiced D2–A3 and D3–D4 behind a 12 dB/oct high-pass at ~200 Hz (their fundamentals thin out, their harmonics — where phones play — stay, the ear still hears the low notes), a nearly saw-like wave (tilt 1.0–1.05) under a ~1.3–2.4 kHz low-pass, the bed's fader −18 so events lead, a faint D1 (0.04) and a softer thump for the floor. The first calm pass (no high-pass, brighter-free) went to a 323 Hz centroid and 7.6 LU phone loss: "lower" by pitch, not by mud.
- Soft clicks: low bodies (560–820 Hz), the edge's band-pass at 2.6 kHz (round 2: 5.2) at a third of its level; still lead every tap by 7–12 dB.
- The master's static gain + true-peak limiter left masters 0.4–0.9 LU short when transients hit the ceiling: `master()` now gives back what the limiter took (up to twice) and lands within 0.15 LU.
- An A/B must be on the same cut: `mix-round2.json` (round 2's takes, faders, sends and 5.5 s room) renders round 2's sound on round 3's picture; it measures as round 2 did (centroid 2.34 kHz, phone loss 1.4 LU).
- Measure for the owner's ear, not only for phones (round 2 review): the phone-band numbers improved (loss 5.3 → 1.6 LU) by moving the score up an octave and adding highs, and the owner heard it as high-pitched and dramatic. Keep the centroid near 1 kHz and win phone translation with harmonics in 200–800 Hz; keep "drama" (risers, swells, long tails, bells) to the one moment that earns it, if any.
- Product sounds can ship quiet: HASHMRK's accents peak at −28 dBFS, so round 1's D5 «pago registrado» played ~22 dB under everything (its stem peaked at −36 dBFS). Set a sample's level with `play(..., { peak: -6 })`, and read the stems' peaks in `npm run listen`.
- Judge translation by the phone band: `npm run listen` measures loudness through HP 280 Hz + LP 12 kHz. Round 1 lost 5.3 LU there (a 37 Hz bed and a dull 760 Hz centroid); round 2 loses 1.6 LU (bed voiced D2–A3 and brighter, swell an octave up, a quiet shimmer), centroid ~2.3 kHz.
- Width: round 1 was near mono (side 17.6 dB under mid, L/R correlation 0.72). Pads with voices spread across the field (warmPad width 0.5–0.6) give side −10 dB, correlation 0.5; wider (0.85) went to 0.33, too wide to trust in mono.
- Every event should lead its own moment: the listen report's `moments` table lists the loudest stems in the 120 ms after each cue and marker. Round 2 needed ticks +3 dB, the bell +6 dB, the «Listo» accent +3 dB before they led over the bed.
- Keep the old voices as takes (`takes: ['warm', 'saw']`): `npm run score -- --takes pull=saw,... --dir audio-r1` renders round 1's voices on today's cut for an A/B by numbers; the studio's mixer A/Bs by ear.
- Check the band report from `npm run score`: a bed of 37 Hz saws dominates the loudness yet vanishes on phone speakers. Keep the sub at ≤ 0.3 and open the bed's filter to ~150 Hz so its harmonics carry.
- Master with one static gain plus a true-peak limiter only if needed (not dynamic loudnorm): the mix keeps its shape and lands on target (−16.0 LUFS, −1.5 dBTP measured).

### Tools
- Playback in the studio (owner, 2026-12-07: "too laggy on transitions"): during the app's transitions every frame is a new 1179 × 2556 PNG to fetch, decode and upload (12 MB each, with mipmaps), and the render waited for each one; the timeline redrew ~13,000 marks a frame and the inspector rebuilt its DOM a frame. Now: half-size WebP proxies (40 KB, a quarter of the pixels, no mipmaps) loaded up front and never waited on while playing (the latest loaded frame stands in), the timeline's lanes cached, readouts only for the visible tab and ~5 a second while playing. Measured in software GL with 80 ms network latency: 56 → 96 picture frames in 8 s of play, the worst gap 213 → 122 ms (the rest is software GL itself; a GPU removes it). Finals are byte-identical (the subpixel grid stays at the capture's size whatever texture plays).
- The studio edits through one store (draft, undo, Save → edits.json) and a film rebuilt from it on every change; sliders and drags must not re-render the panel they live in (the input dies mid-drag): value changes update in place, structural ones redraw.
- Render jobs from the studio: one at a time, npm scripts on the dev server's machine (`shell` on Windows for npm.cmd), progress read from the render's "(n/total)" lines.
- Two software renders in parallel on 4 vCPU: each uses ~1.1 cores, so two run at full speed side by side (~4.5 s/frame each): 16:9 and 9:16 finals together in ~35 min.
- Render from a snapshot (`git worktree` with `out` and `node_modules` linked) while you keep working: nothing you edit reaches the frames.
- A long render must not share a dev server that reloads: an edit to film.ts while frames rendered reloaded the page and the render died at frame 75 (`window.__render` undefined). Render sessions now start Vite with `hmr: false, watch: null`; resume a failed render with `--from N`.
- The set repeats: round 2's recapture gave frames 0–232 byte-identical to round 1's (only frames after the new «Listo» cue differ).
- ffmpeg drawtext: a `%` in label text must be avoided (or written as `%%{...}` expansion); `\%` fails and the label silently disappears.

### Speed (4 vCPU cloud container, software WebGL)
- UI capture: ~0.35 s per frame at DPR 3 (16 s film ≈ 2¼ min).
- Preview frames 960×540, 96 taps: ~0.6 s. Final 1920×1080, 256 taps: ~4.7 s (16 s film ≈ 30 min).
- Score with 7 stems: ~15 s; round 2 (8 tracks, a 4-channel pass per track for dry + its own return): ~19 s. The studio renders mix + stems in ~4 s + ~15 s.
- `npm run coverage` for a whole film: ~1 s. `fit()` solves a pose in a few ms.
