# How it works

```
 real app (web build)          film.ts                           score
 + demo data, clock frozen     shotAt(t) lookAt(t) cues          build(kit) on the same cues
        │                          │                                │
  tools/capture ──► out/…/ui/  ──► engine/player ──► PNG frames ──► tools/encode ──► MP4 / WebM
   one PNG per UI frame            stage + passes      tools/render       ▲
   (deduped) + manifest                                                    │
                                                   tools/score ──► mix, stems, master.wav
```

## 1. The set: the real UI, frame by frame

Monk built an HTML twin of a native Mac app and checked it by pixel diff. When
the product already runs on the web, the real app is the twin: the HASHMRK
set (`projects/hashmrk/set/`) serves the app's own web export, signs in a fake
session, answers every backend request from `fixtures.ts` (a made-up team) and
refuses every other host. Playwright's clock is installed **and paused before
the page loads**; capture then steps it one film frame at a time and performs
the film's cues (taps, keys) at their exact times. Paused-then-stepped is the
only clock setup that repeats to the byte (measured in the Sulat rebuild of
Monk's method, and here).

Output: `out/<film>/ui/` — PNGs at the screen's device scale (393 × 852 pt ×
3 = 1179 × 2556), deduplicated (a still UI is one file), plus `manifest.json`
mapping each UI frame to a file.

**The desk set** (round 4, `projects/hashmrk/set/desk/`): the web app
(`apps/web`, «Escritorio») renders its pages on the server, where Playwright
can't route, so the set runs the real Next app (`next dev`) with its Supabase
URL pointed at a local stub (`../receipt/stub.ts` with `desk/fixtures.ts`):
the coach's session is an ES256 token the stub signs and publishes as its
JWKS (the app verifies it twice), the server's Date is shifted to the set's
moment (`clock.cjs`), and every read the desk makes — the request context,
the money (`get_balances_page`, `get_finance_desk`, the overview), the
calendar, the attendance grid, «Por hacer» — is answered from one club model
(`desk/club.ts`) derived from the native set's books, so the desk and the
phone show the same club and the same figures. `desk/open.ts` opens any desk
page at 1440 × 900 pt at 2× (a laptop), night, clock frozen;
`desk/serve.ts` + `desk/dev.ts` + `desk/discover.ts` are the loop for adding
a page (run it, see what was refused, answer it).

## 2. The stage

World units are points. The screen lies in the XY plane facing +Z on a phone
body (bezel, rounded slab, bevel) on a dark surface. Any screen works: the
film's `ScreenSpec` sets its size, pixel density, corners, bezel and depth
(the phone: 393 × 852 pt at 3×, radius 54; the laptop of «Escritorio»:
1440 × 900 pt at 2×, radius 10, bezel 14), and the subpixel grid follows it. The camera comes from a
`Shot`: target (screen points), distance, azimuth, elevation, roll, focal
length on a 36 mm film back, focus, blur. Image "up" is always the far side of
the phone, so no pose is degenerate.

**The screen shader** turns each captured pixel into a display pixel: three
subpixel stripes with dark gaps, energy-matched to the plain image, plus a
little glow in the cover glass. When a display pixel covers fewer than ~3 film
pixels the mask fades to the mipmapped image (no shimmer on a pull back). The
glass adds the key light's reflection and a fresnel sheen.

Every material writes **linear light in rgb and view depth in alpha** to a
half-float target. `look.set` (0–1) scales everything that is not the display
(surface and body): low values sink the set to black.

**Framing by content** (`engine/framing.ts`, pure three.js math, no WebGL):
`coverage(spec, shot, aspect)` casts a ray per lattice cell and classifies it
as display, bezel, side or surface; `fit(spec, box, angles)` returns the
target and distance that fill the frame with a box on the screen, within a
budget for the set (`maxSet`), cropping the box around its centre when the
budget stops the camera short. Films call `fit` once per pose and aspect;
`npm run coverage` prints the shares per frame, and the contact sheet labels
each still with its screen share.

**The camera as a shot list** (`engine/shots.ts`, round 3): a film names its
poses (fixed, or framed by content with `fit`) per orientation, and lists its
shots: each starts at `at`, cuts in (no `glide`) or glides in from where the
previous shot left the camera, holds its pose, and may creep toward a second
pose over the hold. Between shots nothing moves but a small hand-held breath
scaled to distance. 16:9 and 9:16 have their own lists. `npm run motion`
measures the picture's speed per frame (frame widths per second, cuts counted
apart, from the shot list) and `npm run check` holds every film to the calm
targets in `engine/motion.ts`.

**Edits** (`core/edits.ts`, round 3): a film module exports a factory of its
edits. `projects/<p>/films/<f>/edits.json` (the owner's, written by the
studio's Save) holds look multipliers, per-format pose values, shot changes
(time, glide, ease, pose, creep, removed, added), the mix (faders, mutes,
takes, sends, the room) and the card's words. The loaders (`engine/films.ts`
in the browser, through the studio's server; `tools/lib/films.ts` in Node)
read it and `realize` the film: the factory applies the camera and card edits,
`applyEdits` the look and the mix. So the studio, the renders, the score and
the checks all see the same edited film.

## 3. The film passes (`engine/post.ts`)

1. Scene → half-float, MSAA.
2. Depth of field: per-pixel circle of confusion from depth
   (`blur × max(0, |d − focus| / d − inFocus)`, capped at `maxBlur` of frame
   height); scatter-as-gather over a golden-angle disc (256 taps final, 96
   preview, 32 draft), rotated per pixel and frame; background taps cannot
   blur over a sharper foreground.
3. Bloom: 13-tap downsample chain (Karis average on the first level) and tent
   upsample.
4. Grade: lateral chromatic aberration, bloom mix, exposure, highlight
   shoulder, vignette, sRGB, grain (per frame, stronger in the mids), fade,
   overlay card, dither.

## 4. The score

`core/score.ts` + `engine/audio/`. A film's `score` names tracks (fader, pan,
reverb send) and a `build(kit)` that schedules voices — `tick`, `pad`,
`room`, `thump`, `riser`, `play(sample)` — on an `OfflineAudioContext`, from
the film's own cues and curves (e.g. the Pull track's cutoff follows the
camera's speed). Reverb is a generated stereo impulse (damped noise tail).
Master: 22 Hz high-pass, glue compressor, safety limiter. `tools/score.ts`
renders the mix and every stem, then masters to the score's target with one
static gain and a true-peak limiter only if needed, and prints EBU R128
numbers.

Stems: one offline pass per track, 4 channels: the track dry on 0–1 and its
own reverb return on 2–3 (the other tracks' voices go to a node that reaches
nothing, so the graph never renders them). Σ dry + Σ returns = the mix bus.
Files carry `stem-<id>` and the summed `stem-reverb`; the studio keeps the
per-track returns (`wet-<id>`) for its mixer.

Takes: a track may list `takes` (first = the film's). The build function asks
`kit.take(id)`; a render can ask for others (`MixOverrides.takes`, `npm run
score -- --takes pull=saw --dir audio-b`, the studio's take menus).

Voices (`engine/audio/voices.ts`): `click` (2 ms band-passed edge, three
inharmonic modes, a low knock, seeded variation, panned), `warmPad` (a soft
periodic wave, voices spread across the field and drifting), `bell` (FM),
`whoosh` (stereo noise through a sweeping band-pass, travelling pan),
`shimmer`, `room`, `thump`, `riser`, and `play(sample, { peak })`, which sets a
sample's level whatever the file's own.

`npm run listen` is the listening report: loudness and true peak, bands, the
loss through a phone speaker's band, stereo width and correlation, spectral
centroid, each stem's level, which stems lead at each cue and marker, and a
picture (spectrogram over the stems' lanes, with cues and markers).

## 5. The studio (and the editor)

`npm run studio`. The same `FilmPlayer` the headless render uses, at draft
quality while playing and preview/final when paused. Transport, SMPTE clock,
markers, cue dots, the dolly curve, the score and every stem as lanes, the
camera and look values at the playhead (ƒ = driven by a function of t), look
sliders that multiply `lookAt` live (saved as the film's `look` edit),
and per-stem levels at the playhead. State lives in the URL hash.

The **Mixer** tab: per track mute, solo, fader and take, plus the reverb
return. Faders, mutes and solos are live: the studio plays every dry stem and
return through gains and a live copy of the master chain. A take re-renders
that track's stem offline; the whole mix re-renders offline a moment after
any change (the Score lane, the meters and "Download WAV" are that mix). A/B
flips between the film's own mix and the mixer's; "Copy mix as JSON" gives
the faders, reverb and takes. The mixer's state is the film's `mix` edit.

Since round 3 the studio is the owner's editor (`docs/studio-guide.md`): the
**Look** sliders, the **Shots** tab (the shot list per format; the selected
shot's frame by sliders or by dragging the picture, which raycasts the screen
plane so the point under the pointer stays under it; live motion and set
readouts), the timeline's **Shots** lane (drag a cut to retime), the **Card**
tab and the **Render** tab all change one draft of the edits (`studio/store.ts`,
undo/redo, Save → `PUT /__studio/edits`). The player draws a proxy of the
current film, rebuilt from the draft on every change. Render jobs
(`tools/lib/jobs.ts`: card, score, draft, review, finals) run this repo's npm
scripts on the dev server's machine and use what is saved; deliveries play in
the tab.

## 6. Render and deliver

`--draft` renders preview quality at half size into `out/<film>/<format>-draft/`
and `encode --preset draft` makes its MP4: a quick look that never overwrites
the finals.

`tools/render.ts` opens `render.html` headless, renders each frame, reads it
back and writes a PNG (resumable by range).

**Web media** (round 4): `npm run web` encodes one film × format for a web
page (muted MP4 H.264 + two-pass VP9 WebM, each brought under a byte budget by
stepping its CRF; AVIF/WebP/JPEG posters from a chosen frame; the loop's seam
measured against the film's own frame steps and cuts). `npm run kit` does it
for every film a project's `kit.json` lists and writes a `manifest.json`
(hashmrk's landing kit: `projects/hashmrk/landing/kit.json`). A film for the
web sets `loop: true` (a shot list's breath becomes periodic in its length:
`wanderLoop`); round 4's loops also set `stillNoise: true` (grain, dither
and the blur's tap rotation hold still: a fine still texture instead of
boiling grain the encoder smears; it costs ~20–25% more bits at the same CRF
under a breathing camera, measured, so it is a look choice). `tools/encode.ts` makes the
master (H.264 High CRF 16, AAC 320k, BT.709 tags; film grain is costly to encode, so masters run ~5 MB a second), a social cut (audio at −14
LUFS) and a hero loop (muted, small MP4 + VP9 WebM + poster).

Speeds measured in a 4-vCPU cloud container without a GPU: preview frames
(960×540, 96 taps) ≈ 0.65 s; finals at 1080p with 256 taps take several
seconds each. On a workstation GPU (`STUDIO_GPU=1`) the same passes run in
real time in the studio.
