# Studio

Product films from code. The real product UI is captured frame by frame under
a frozen clock, laid on a phone in a three.js stage, filmed through a virtual
lens (depth of field, bloom, grain), and scored in Web Audio from the same
timeline. One film definition makes the 16:9 master, the 9:16 / 1:1 social
cuts and the muted landing-page loop.

Started from Alasdair Monk's Rex trailer method — see
[`docs/reference-rex.md`](docs/reference-rex.md) — and
[`docs/how-it-works.md`](docs/how-it-works.md) for this engine.

## Setup

Node 20+, ffmpeg on the PATH, and Playwright's Chromium.

**Windows (PowerShell):**

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
git clone https://github.com/steelhere11/STUDIO.git Studio
cd Studio
npm install
npx playwright install chromium
```

**Linux / macOS:** the same with your package manager.

## Use

```bash
npm run studio
```

Opens the studio at http://localhost:5190: pick a film, scrub, play with the
score — and edit it: the look, the shots and how each is framed (drag the
picture), the mix (faders, takes, tone, reverb), the end card's words; Save
writes the film's `edits.json`, and the Render tab makes drafts, review copies
and finals from it. The owner's guide: [`docs/studio-guide.md`](docs/studio-guide.md).

Checks that don't need eyes or ears on every frame:

```bash
npm run sheet -- --film hashmrk/pago --every 0.75   # contact sheet, each still with its screen share
npm run coverage -- --film hashmrk/pago             # how much of each frame is screen vs the set
npm run listen -- --film hashmrk/pago               # loudness, phone band, width, stems, a spectrogram
```

```bash
npm run film -- --film hashmrk/pago --social --hero 5:11
```

Renders everything for a film into `out/hashmrk/pago/deliver/`. On a machine
with a GPU, prefix `STUDIO_GPU=1` (PowerShell: `$env:STUDIO_GPU=1;`) to render
on it: much faster than software rendering.

Step by step: `npm run capture`, `npm run score`, `npm run card`, `npm run
render`, `npm run encode` (see `CLAUDE.md` for flags).

## Capturing HASHMRK

The HASHMRK set runs the app's own web export with a made-up demo team
(«Halcones Flag», `projects/hashmrk/set/fixtures.ts`): no backend, no real
data, every other host refused. With a flag-manager checkout next to this one
(`npm install` done there), build the export once per UI change, then capture:

```bash
npm run hashmrk:web
npm run capture -- --film hashmrk/pago
```

`FLAG_MANAGER_DIR` points at another checkout; `HASHMRK_WEB` at an export
built elsewhere. `npx tsx projects/hashmrk/set/walk.ts` walks the whole
payment flow and screenshots each step (a quick check that the set still
works after an app change).

## Make a new film

Copy `projects/hashmrk/films/pago/` to a new folder: `beats.ts` (times and
screen positions), `film.ts` (cues, poses, look, score), `capture.ts` (how to
perform the cues on the product). For a new product, add
`projects/<product>/` with its set, brand, sounds and cards.
