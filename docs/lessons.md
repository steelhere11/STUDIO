# Lessons and rulings

The studio's memory. Read before making a film; add to it after every round
(newest first within each section). A ruling is the owner's word; a lesson is
something we measured or learned the hard way.

## Owner rulings

- 2026-12-04 (round 2) — Seen: the opening of «Registrar un pago». **Keep the display's subpixels in macro**: the owner likes seeing the phone's pixels.
- 2026-12-04 (round 2) — **Show much less of the 3D set**: the surface the phone lies on and the phone's edge should rarely be on screen. The screen is the picture; the phone is a frame we glimpse at most. Their biggest note. Measured per frame by `npm run coverage` (see Lessons → Camera).
- 2026-12-04 (round 2) — **Show the receipt and other parts of the product** (their words: "maybe we could also show our receipt or other things").
- 2026-12-04 (round 2) — No notes yet on sound, the end card (slogan, «klubu.app»), length or the night look: those stay drafts (below).
- 2026-12-04 — First film: **registering a payment** (HASHMRK). On-screen text in **Spanish** (the app's own es-MX UI).
- 2026-12-04 — The system lives in its own private repo, **Studio**, for HASHMRK and other projects.
- 2026-12-04 — Owner's machine: **HP ZBook 15 G5** (Windows, no Apple Silicon). The studio runs there in Chrome; heavy renders can run there with `STUDIO_GPU=1` or in a cloud session in software.
- 2026-12-04 — References: Alasdair Monk's Rex trailer (`docs/reference-rex.md`) and a product video with tilted UI cards, shallow focus, grain and colour only on small icons (source unknown).

## Waiting for a ruling (drafts in the films)

- End card slogan «Cobra sin perseguir a nadie.» and the URL «klubu.app» (`projects/hashmrk/cards/end.html`).
- Film length (pago: 16 s) and pacing; night look vs day look; 24 fps.
- Whether to show the button's busy spinner before the receipt (the set answers instantly; hold the route to film it).

## Lessons

### The set (real app, demo data)
- Playwright's clock must be **installed and paused** before the page loads, and stepped with the set's `run()` (which waits for the network and fonts after each slice). Anything else drifts and frames stop repeating.
- The web app's screen changes are **cuts** (no push animation on web). Let the camera move across a cut so it reads as one shot.
- HASHMRK refuses to tick a charge before an amount: type first, then tick. While the amount field is focused it shows the raw «850»; it formats to «$850.00» on blur (the tick blurs it).
- The «Pago registrado» receipt only appears when the flow starts from Finanzas (a cold link to the form returns to Inicio).
- `layout.json` keeps `name` (where an element was first seen) and `name.rest` (where it was last seen: a rising sheet at rest). Text probes by regex can match later screens (`/^Atrasado/` also matches «Atrasados»): aim at `name`, not `name.rest`, for anything that changes.

### Camera (16:9, 393 × 852 pt screen)
- Macro on 12–15 pt text: distance 54–60 pt, 50 mm, blur 0.07 — the subpixels read clearly.
- Big figures (the 44 pt amount): distance ~250 pt; closer crops the digits.
- Whole phone with margin: distance ~1,420 pt, 33 mm, azimuth −16°, elevation 57°, aim ~60 pt below the screen's centre (the near end looks bigger).
- One film back (short side 20.25 mm) for every aspect keeps a subject the same share of the frame's short side in 16:9, 9:16 and 1:1.

### Look
- Keep the cover glass dim (base reflectance ~0.001): more lifts the UI's blacks to grey and flattens night-mode cards against their background.
- Bezel specular must be tight (power ~140, ×0.08) or the phone gets a white outline in wides.

### Score
- Check the band report from `npm run score`: a bed of 37 Hz saws dominates the loudness yet vanishes on phone speakers. Keep the sub at ≤ 0.3 and open the bed's filter to ~150 Hz so its harmonics carry.
- Master with one static gain plus a true-peak limiter only if needed (not dynamic loudnorm): the mix keeps its shape and lands on target (−16.0 LUFS, −1.5 dBTP measured).

### Speed (4 vCPU cloud container, software WebGL)
- UI capture: ~0.35 s per frame at DPR 3 (16 s film ≈ 2¼ min).
- Preview frames 960×540, 96 taps: ~0.6 s. Final 1920×1080, 256 taps: ~4.7 s (16 s film ≈ 30 min).
- Score with 7 stems: ~15 s.
