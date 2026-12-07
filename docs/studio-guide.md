# The studio: making your own changes

The studio is where you change a film yourself: its look, its shots and how
each one is framed, the sound's mix, the end card's words, and where you
render it. Everything you change is saved next to the film, in
`projects/<project>/films/<film>/edits.json` (for «Registrar un pago»:
`projects/hashmrk/films/pago/edits.json`). The renders, the checks and the
next round of work all read that file, so your changes stay.

There are two ways to use it.

## 1. In the browser, nothing to install

Open **<https://claude.ai/artifact/2qvSQFpn9wwnB3ufbeLced>** (your private
page; "Studio · HASHMRK films" in your artifacts). It is the same studio:
every tab below works, the picture and the sound are computed in your browser.
What differs:

- **Save** keeps your changes in the page itself (its database), where Claude
  reads them. Tell Claude "render my studio edits": it copies them into the
  film's `edits.json`, renders, and the new review copies show up in the
  Render tab.
- **Rendering** isn't done in the browser; the Render tab says so and plays
  the review copies delivered with the page.
- The end card is drawn live as you type (the finals render it from the same
  layout).
- It needs WebGL: Chrome or Edge with graphics acceleration on (the page says
  so if it's off). A wide window works best; it also stacks on a narrow one.

## 2. On your computer, with renders

Everything above, plus renders on the ZBook's graphics card, and Save writes
`edits.json` straight into your copy of the repo.

### Set up once (Windows)

The quick way: run `tools/windows/install-studio.ps1` (right-click → Run with
PowerShell). It installs Git, Node.js and ffmpeg with winget if they're
missing, gets the studio into your user folder, installs its parts and its
renderer, and puts a **Studio** launcher on the desktop that starts it on the
graphics card and opens it in the browser. Run it again any time to update.

By hand, the same steps:

1. Install three things (each once):
   - **Git for Windows**: <https://git-scm.com/download/win> (or GitHub Desktop: <https://desktop.github.com>).
   - **Node.js 22 LTS**: <https://nodejs.org> (the "LTS" installer).
   - **ffmpeg**, in a terminal (PowerShell):

     ```bash
     winget install Gyan.FFmpeg
     ```

     then close and reopen the terminal.
2. Get the studio (it's private: sign in to GitHub when asked):

   ```bash
   git clone https://github.com/steelhere11/STUDIO.git
   ```

   (or in GitHub Desktop: File → Clone repository → `steelhere11/STUDIO`).
3. In the `STUDIO` folder, install its parts and the browser it renders with:

   ```bash
   npm install
   ```

   ```bash
   npx playwright install chromium
   ```

### Start it

In the `STUDIO` folder:

```bash
npm run studio
```

and open <http://localhost:5190> in Chrome. To render on the ZBook's graphics
card (much faster finals), start it this way instead (PowerShell):

```bash
$env:STUDIO_GPU=1; npm run studio
```

Stop it with Ctrl+C in the terminal.

## The films

- **Registrar un pago** (`hashmrk/pago`): the 18.5 s film with sound and the end card.
- **Registrar un pago (landing loop)** (`hashmrk/pago-loop`, round 4): the same picture, muted, no card, looping.
  Its shots and times are pago's; edit them here and they apply to the loop.
- **Escritorio (landing loop)** (`hashmrk/escritorio`, round 4b): the web app on a laptop screen, 17 s, gliding from
  part to part with no cut. It has its own motion limits (a little more motion than pago, by your round 4 review).
- **Escritorio (hero loop)** and **Finanzas (hero loop)** (`hashmrk/escritorio-hero`, `hashmrk/hero`): 8 s, one shot
  each, seamless. Their camera is a formula, not a shot list, so only the Look tab edits them.

## Moving around

- **Space** plays and pauses; **←/→** step a frame; **Shift+←/→** jump between
  markers; click or drag on the timeline to go anywhere.
- At the top: the film, the **format** (16:9, 9:16, 1:1, 4:5, and 21:9 for the landing page's short wide windows), the preview
  quality and size. The preview is lighter than a final render; set quality
  to *final* and size to *full res* to judge a still.

## What you can change

**Look** (tab): exposure, bloom, grain, vignette, aberration, blur, the
subpixel mask and the key light, as × over the film's own look (1.00 = as the
film has it). Double-click a slider to put it back.

**Shots** (tab): the film is a list of shots per format (16:9 and 9:16 have
their own).

- Each shot has a start time (**at**), how it comes in (**in**: 0 is a cut;
  0.8 means the camera glides in over 0.8 s), the **frame** it holds, and
  optionally a frame it **creeps** toward while it holds.
- Select a shot (in the list, or click it on the timeline's *Shots* lane) to
  edit its frame. With the playhead in that shot you can work in the
  picture: **drag** to move the frame, **scroll** to go closer or farther,
  **Shift+drag** to circle around, **Alt+drag** to roll, **Alt+scroll** to
  change the lens. Or use the sliders.
- On the timeline's *Shots* lane, **drag a cut** (a shot's left edge) to
  move it.
- **Add a shot at the playhead** starts a new shot holding exactly what the
  camera sees there; then reframe it.
- The panel's first line measures the motion live against the calm targets
  (from your note "too much motion"), and under the frame it shows how much
  of the picture is the phone or the table (keep it under 5%). Red means a
  change went past one of them; it still saves.
- The app's own actions (the taps, the typed 850, the receipt rising) happen
  at fixed times, shown as markers and dots. Cut on them or between them;
  changing *when the app does things* needs a new capture (ask Claude).

**Mixer** (tab): per track a fader, mute, solo and **take** (each track has
round 3's *calm* sound first and the older ones after it), its tone (**low**
and **high**: turn *high* down to make a track less bright) and its **room**
(how much reverb), plus the reverb's return. The spectrum under the tracks
shows what plays, with its centre of weight (lower = darker). **A · film /
B · mixer** compares the film's own mix with yours. Your mix is saved with the
film.

**Card** (tab): the slogan (type it, or pick one of the drafts) and the web
address under it (or none). *Save and render the card* makes the new card;
seek to the end to see it.

**Render** (tab): renders use what is saved.

- **Draft copy**: the whole film, light and quick, to see a change move.
- **Review copy**: the full-quality picture as a light MP4 for your phone.
- **Finals**: the master, the social cut (−14 LUFS) and the review copy.
- They render the format chosen at the top. Below, everything delivered:
  click a name to play it in place, ↓ to download.

## Saving, undoing, sharing

- **Save** (Ctrl+S) writes `edits.json`. **Undo / Redo** (Ctrl+Z, Ctrl+Shift+Z)
  step through your changes; **Revert** goes back to the last save. A dot on
  Save means there are unsaved changes.
- **Before/after** (or the C key) flips the picture between your unsaved
  changes and the saved film at the same frame.
- To hand your changes over, commit and push `edits.json` (GitHub Desktop:
  write a line like "my changes to pago", Commit, Push), or just say in the
  next session that you changed things in the studio: Claude reads
  `edits.json` before touching the film and keeps your choices.
- Nothing you do in the studio changes the film's code; deleting `edits.json`
  (or Revert before saving) takes the film back to the code's version.
