# Reference: the Rex trailer (Superlogical, Dec 2026)

The film this studio started from. Alasdair Monk made Rex's launch trailer
(Rex is Superlogical's terminal app for the Mac) and showed how in a thread on
X, with nine "behind the scenes" panels from his own studio app ("rexdr").
What follows is his own account, his panels, and what we read off them.

## His account (the thread, verbatim)

> For the site, I had an agent spend all night building a UI clone of our macOS
> app in html/css, so that it would be infinitely scalable and we could animate
> it easily for the site to tell various stories. It worked so well thanks to
> continually checking pixel difference between the native app and the twin,
> the output was almost perfect.
>
> Once I had the twin, I wanted to add depth of field and perspective. The
> obvious answer was to put the animated html scene in threejs, but you can't
> directly do this, so instead I take a still of every 2d frame and project it
> into 3d space, then take all the stills rendered against a virtual clock and
> render a video out from them all.
>
> For the launch video I created a little 3d studio app UI in the style of
> Blender so I could easily control the storyboard, animations and shaders and
> see the effects in realtime without needing to re-render. It worked so well,
> and I got the whole video together in an hour or so of tweaking.
>
> The sound for the video is also entirely synthesised in Web Audio with reverb
> and other effects added per track. This is part of the reason I didn't use
> something like Blender directly: web technologies were so prevalent for this
> one, it was so much easier just to keep everything on one "platform".
>
> The audio was initially prompted from some vague direction. Then I had it
> split into stems and isolated. This allowed for some messing around with
> levels etc, and the ability to "audition" other sounds as needed.
>
> Since the audio interface is specifically designed for cuing this video, it
> ties in nicely with whats seen on screen at the playhead.

## His panels (what each shows)

**01 The stage.** three.js, 3840 × 2160, 24 fps. A film camera (33.1 mm, FOV
34.0°, 1,151 pt out, elevation 57.7°, azimuth −16.2°, roll −3.0°) over the
window lying on a surface. Key light: "a Gaussian pool in the shader". Depth of
field: focus 1,184 pt, blur 0.050, in focus ±1.2 %, max blur 4.5 % of frame,
256 samples on a golden-angle spiral. Film: exposure 1.75, bloom 0.55,
shoulder knee 0.70, vignette 0.60, grain 0.05. Scene: "Rex twin · Svelte +
xterm.js", 1440 × 900 pt; "21 keys · 216 filmed"; score "synthesised · −16
LUFS". Timeline tracks: ticks, cursor, dolly, score; markers Cursor, Pull back,
Alive, Black, "It's time.", URL, End (≈32 s, 768 frames). Every camera value
carries an ƒ: "driven by shotAt(t) in timeline.ts. No keyframes anywhere in
the film."

**03 The cursor, in macro.** Display pixels at 2 per point (the twin's frame,
unlit) beside the same pixels lit through an R·G·B subpixel mask in the
fragment shader. The cursor is one pixel wide, 500 ms on, 500 ms off.

**04 The window's shader** (node graph): twin frame (alive-3250@4x.png,
sequence of 21 keys, mip bias −0.35) → display pixels (2 px/pt,
`floor(uv · 2880×1800) + 0.5`) → subpixel mask (stripes R·G·B, gap 0.055,
rows 0.07–0.93, gain + fill 3.4×, glass glow 0.06) → paint out the cursor
between blinks → detail (`1 − smoothstep(0.1, 0.3, fwidth(px))`: the mask
fades as a display pixel shrinks, so the pull back never shimmers) → mix →
glass (sheen 0.010, rim 1.6 pt, fresnel `pow(1 − N·V, 4)`) with a light pool
(σ 620 pt) → output in linear light, half float, depth in alpha.

**06 The passes.** 1 scene (linear light, depth in alpha) → depth → circle of
confusion → 2 depth of field (disc on a golden-angle spiral, 256 taps) → 3–9
bloom (per channel, ¼ size, blurred three times) → 10 final (exposure,
shoulder, vignette, sRGB, grain).

**Sound 01 Scored to picture / 02 The mix.** Web Audio, 48 kHz, −16 LUFS.
Tracks: Ticks (noise burst + knock, 24 hits on the cursor blinks), Pull (A1
saws, A0 sub; its low-pass cutoff "rides the camera" — opens with the camera's
speed), Swell (A1 + E2 saws, opening), Room tone (noise under 320 Hz), Reverb
(5.5 s convolution, aux from all four), Master (HP 22 Hz, compressor −26 dB
1.6:1, +15.9 dB, limiter −1.3 dBTP ×4 oversampled). Bounce 48 kHz 32-bit
float; stems sum to the mix. A spectrum analyser, per-track EQ curves, and
"smart controls" per track with a "Change prompt" button (the track's code
was written from a prompt).

## What we took

1. **The product UI is real, then filmed.** His twin was an HTML clone checked
   by pixel diff. Ours is better than a twin when the product already runs on
   the web: the real app with demo data and a frozen clock (see
   `projects/hashmrk/set/`). For a native-only product, build the twin and
   keep the pixel-diff loop.
2. **2D animates under a virtual clock; 3D films the stills.** Every UI frame
   is captured with the page's clock paused and stepped (Playwright's clock:
   paused before load, then stepped, is the only setup that repeats to the
   byte), then laid on the screen in three.js.
3. **Everything is a function of t.** No keyframes: `shotAt(t)`, `lookAt(t)`,
   cues in one list that both the set and the score read.
4. **Linear light, depth in alpha, filmic passes.** DOF by scatter-as-gather
   on a golden-angle disc, bloom mip chain, shoulder, vignette, grain.
5. **The score is code on the same timeline**, rendered offline, with stems,
   reverb per send, a master chain, loudness measured (EBU R128).
6. **A studio built for the film**: live preview at the playhead, values with
   ƒ, the score's lanes under the picture. Panels get added per film; the core
   stays small.
