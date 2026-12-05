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

## 2. The stage

World units are points. The screen lies in the XY plane facing +Z on a phone
body (bezel, rounded slab, bevel) on a dark surface. The camera comes from a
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

## 5. The studio

`npm run studio`. The same `FilmPlayer` the headless render uses, at draft
quality while playing and preview/final when paused. Transport, SMPTE clock,
markers, cue dots, the dolly curve, the score and every stem as lanes, the
camera and look values at the playhead (ƒ = driven by a function of t), look
sliders that override `lookAt` live (copy them back into the film as JSON),
and per-stem levels at the playhead. State lives in the URL hash.

The **Mixer** tab: per track mute, solo, fader and take, plus the reverb
return. Faders, mutes and solos are live: the studio plays every dry stem and
return through gains and a live copy of the master chain. A take re-renders
that track's stem offline; the whole mix re-renders offline a moment after
any change (the Score lane, the meters and "Download WAV" are that mix). A/B
flips between the film's own mix and the mixer's; "Copy mix as JSON" gives
the faders, reverb and takes to paste back into the film. The mixer's state is
kept per film in the browser (localStorage).

## 6. Render and deliver

`tools/render.ts` opens `render.html` headless, renders each frame, reads it
back and writes a PNG (resumable by range). `tools/encode.ts` makes the
master (H.264 High CRF 16, AAC 320k, BT.709 tags; film grain is costly to encode, so masters run ~5 MB a second), a social cut (audio at −14
LUFS) and a hero loop (muted, small MP4 + VP9 WebM + poster).

Speeds measured in a 4-vCPU cloud container without a GPU: preview frames
(960×540, 96 taps) ≈ 0.65 s; finals at 1080p with 256 taps take several
seconds each. On a workstation GPU (`STUDIO_GPU=1`) the same passes run in
real time in the studio.
