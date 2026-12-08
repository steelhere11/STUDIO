/**
 * The studio: live preview of any film at any instant, scrubbable, with the
 * score in sync, the camera and look values at the playhead — and the editor
 * (owner, 2026-12-06: "use the studio to make my own changes to the videos"):
 * the look, the shots and their framings, the mix, the end card's words, all
 * saved to the film's edits.json and rendered from the Render tab. What you see
 * here is the same code the headless render runs (engine/player.ts), at a
 * lower quality.
 */
import * as THREE from 'three';

import { formatOf, realize, type FilmExport, type FormatKey, type LookEdits } from '../core/edits';
import { formats, frameAt, frameCount, type Film, type FormatName } from '../core/film';
import { renderScoreBuffers } from '../engine/audio/score-engine';
import { filmIds, loadFilmExport } from '../engine/films';
import { loadFilmEdits, savedWhere } from './persist';
import { assetUrl, HOSTED } from '../engine/assets';
import { FilmPlayer } from '../engine/player';
import { QUALITY } from '../engine/post';
import { Stage } from '../engine/stage';
import { Mixer } from './mixer';
import { CardPanel, HostedRenderPanel, JobsClient, RenderPanel, ShotsPanel, type StudioCtx } from './panels';
import { EditsStore } from './store';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------------------------------------------------------------- state

const hash = new URLSearchParams(location.hash.slice(1));
const state = {
  // The film being worked on opens first (the hero loop sorts ahead of it).
  filmId: hash.get('film') ?? filmIds.find((id) => id === 'hashmrk/pago') ?? filmIds[0],
  // Without a time in the address, open on the opening macro (frame 0 is black: the film fades in).
  t: Number(hash.get('t') ?? 1.5),
  format: (hash.get('format') ?? '16:9') as FormatName,
  quality: (hash.get('q') ?? 'preview') as keyof typeof QUALITY,
  res: Number(hash.get('res') ?? 0.5),
  playing: false,
  loop: false,
  muted: false,
};

/** The look sliders: multipliers over the film's lookAt(t), saved in edits.json as `look`. */
const SLIDERS: { key: keyof LookEdits; label: string; min: number; max: number; step: number; def: number; mode: 'mul' | 'set' }[] = [
  { key: 'exposure', label: 'Exposure ×', min: 0.3, max: 2.5, step: 0.01, def: 1, mode: 'mul' },
  { key: 'bloom', label: 'Bloom ×', min: 0, max: 3, step: 0.01, def: 1, mode: 'mul' },
  { key: 'grain', label: 'Grain ×', min: 0, max: 3, step: 0.01, def: 1, mode: 'mul' },
  { key: 'vignette', label: 'Vignette ×', min: 0, max: 2, step: 0.01, def: 1, mode: 'mul' },
  { key: 'aberration', label: 'Aberration ×', min: 0, max: 4, step: 0.01, def: 1, mode: 'mul' },
  { key: 'blur', label: 'Blur ×', min: 0, max: 3, step: 0.01, def: 1, mode: 'mul' },
  { key: 'pixelMask', label: 'Pixel mask ×', min: 0, max: 1, step: 0.01, def: 1, mode: 'mul' },
  { key: 'lightGain', label: 'Key light ×', min: 0, max: 3, step: 0.01, def: 1, mode: 'mul' },
  { key: 'sheen', label: 'Studio light in the glass ×', min: 0, max: 3, step: 0.01, def: 1, mode: 'mul' },
  { key: 'rim', label: 'Studio light in the frame ×', min: 0, max: 3, step: 0.01, def: 1, mode: 'mul' },
];

/** The film module's export (a Film or a factory of its edits), the edits, and the film as edited right now. */
let exp: FilmExport;
let store: EditsStore;
let film: Film;
/** The film as last saved (for before/after). */
let filmSaved: Film;
/** Before/after: show the saved film instead of the draft, at the same frame. */
let compare = false;
/** What the player renders: the current `film` (rebuilt on every edit), or the saved one while comparing. */
const wrapped = new Proxy({} as Film, { get: (_o, k) => ((compare ? filmSaved : film) as unknown as Record<string | symbol, unknown>)[k] });
let player: FilmPlayer;
let shotsPanel: ShotsPanel | null = null;
let cardPanel: CardPanel | null = null;
/** The camera edits the studio's score was rendered with (the bed rides the camera): re-render when they change. */
let scoreCamera = '';
const audio: Record<string, AudioBuffer> = {};
let audioCtx: AudioContext | null = null;
let source: AudioBufferSourceNode | null = null;
let mixer: Mixer | null = null;
/** Preview playback only: brings the film's mix to a -1 dBFS peak (finals are mastered by tools/score.ts). */
let previewGain = 1;
let playingStems = false;
let playStart = { t: 0, clock: 0 };
let busy = false;
let dirty = true;
let lastMs = 0;
let lastReadout = 0;

function saveHash() {
  const h = new URLSearchParams({ film: state.filmId, t: state.t.toFixed(3), format: state.format, q: state.quality, res: String(state.res) });
  try {
    history.replaceState(null, '', `#${h}`);
  } catch {
    /* a sandboxed page may not own its address */
  }
}

/** The film from its export and the draft edits (the mix stays the code's: the mixer plays the edited mix live). */
function rebuild() {
  film = realize(exp, store.draft, { mix: false });
  dirty = true;
  touchTimeline();
}

function rebuildSaved() {
  filmSaved = realize(exp, store.saved, { mix: false });
  dirty = true;
}

/** Before/after (key C or the button): the saved film and the draft at the same frame. */
function setCompare(on: boolean) {
  compare = on && store.dirty;
  $('compare').classList.toggle('on', compare);
  $('compare').textContent = compare ? 'Showing saved' : 'Before/after';
  dirty = true;
}

const formatKey = (): FormatKey => formatOf(formats[state.format].width / formats[state.format].height);

// ---------------------------------------------------------------- setup

async function boot() {
  const filmSel = $<HTMLSelectElement>('film');
  filmSel.innerHTML = filmIds.map((id) => `<option${id === state.filmId ? ' selected' : ''}>${id}</option>`).join('');
  filmSel.onchange = () => {
    state.filmId = filmSel.value;
    state.t = 0;
    saveHash();
    location.reload();
  };
  $<HTMLSelectElement>('format').value = state.format;
  $<HTMLSelectElement>('quality').value = state.quality;
  $<HTMLSelectElement>('res').value = String(state.res);
  $<HTMLSelectElement>('format').onchange = (e) => {
    state.format = (e.target as HTMLSelectElement).value as FormatName;
    resize();
    shotsPanel?.render();
  };
  $<HTMLSelectElement>('quality').onchange = (e) => {
    state.quality = (e.target as HTMLSelectElement).value as keyof typeof QUALITY;
    player.setQuality(state.quality);
    dirty = true;
    saveHash();
  };
  $<HTMLSelectElement>('res').onchange = (e) => {
    state.res = Number((e.target as HTMLSelectElement).value);
    resize();
  };

  exp = await loadFilmExport(state.filmId);
  store = new EditsStore(state.filmId, await loadFilmEdits(state.filmId));
  rebuild();
  rebuildSaved();
  scoreCamera = JSON.stringify(store.draft.camera ?? {});
  const fmt = formats[state.format];
  if (!webglWorks()) {
    $('viewport').insertAdjacentHTML(
      'beforeend',
      `<div class="no-gl"><b>The picture needs WebGL, and this browser has it turned off here.</b><br>Open the studio in Chrome or Edge on your computer. If it's already Chrome: Settings → System → turn on "Use graphics acceleration when available", then reload.</div>`,
    );
    throw new Error('no WebGL');
  }
  player = await FilmPlayer.create($<HTMLCanvasElement>('canvas'), wrapped, {
    width: Math.round(fmt.width * state.res),
    height: Math.round(fmt.height * state.res),
    quality: QUALITY[state.quality],
  });
  if (HOSTED) {
    // No tool can render the card here: draw it live from the film's words (the same layout as its HTML).
    player.cardSource = (src, size) => {
      const card = film.card;
      if (!card?.draw || !src.includes(card.out.split('{aspect}')[0])) return null;
      return card.draw(size.width, size.height, card.query ?? {}, assetUrl).then((cv) => {
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.NoColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        return tex as THREE.Texture;
      });
    };
  }
  // Load the playback proxies up front (a few MB): the first play is as smooth as the next.
  void player.frames?.warm((done, total) => {
    if (done === total || done % 10 === 0) $('vpInfo').dataset.loading = done === total ? '' : `loading playback frames ${done}/${total}`;
  });
  $('fpsLabel').textContent = String(film.fps);
  $('frameTotal').textContent = String(frameCount(film));
  document.title = `studio · ${film.title}`;

  wireTransport();
  wireTimeline();
  wireTabs();
  buildInspector();
  wireEditing();
  resize();
  requestAnimationFrame(tick);

  if (film.score) {
    mixer = new Mixer({
      get film() {
        return film;
      },
      audio,
      now,
      playing: () => state.playing,
      restart: () => {
        pause();
        play();
      },
      changed: () => {
        peaksCache.clear();
        touchTimeline();
        dirty = true;
      },
      initial: store.saved.mix,
      mixChanged: (mix) => store.change((d) => (d.mix = structuredClone(mix)), 'mix'),
    });
    mixer.mount($('paneMixer'));
    const t0 = performance.now();
    await renderScore();
    console.log(`score: mix and stems in ${Math.round(performance.now() - t0)} ms`);
  }
}

/** The score's mix and stems for the film as it stands (after a camera edit, the bed's filter rides a new camera). */
async function renderScore() {
  if (!film.score || !mixer) return;
  scoreCamera = JSON.stringify(store.draft.camera ?? {});
  Object.assign(audio, await renderScoreBuffers(film, { only: ['mix'], mix: mixer.overrides }));
  previewGain = peakGain(audio.mix);
  // Per track: the dry stem and its own reverb return (the mixer plays these live); the summed return for its lane.
  const stems = [...film.score.tracks.flatMap((tr) => [`stem-${tr.id}`, `wet-${tr.id}`]), 'stem-reverb'];
  const o = mixer.overrides;
  // Stems at the code's faders, sends and tone (the mixer plays those live); takes and the room shape need a render.
  Object.assign(audio, await renderScoreBuffers(film, { stems: true, only: stems, mix: { takes: o.takes ?? {}, room: o.room } }));
  peaksCache.clear();
  touchTimeline();
  dirty = true; // the meters read the stems: refresh them
  if (state.playing) {
    pause();
    play();
  }
}

// ---------------------------------------------------------------- editing

const $status = () => $('editStatus');
function setStatus(msg: string) {
  $status().textContent = msg;
}

function updateSaveUi() {
  const d = store.dirty;
  $('save').toggleAttribute('disabled', !d);
  $('revert').toggleAttribute('disabled', !d);
  $('undo').toggleAttribute('disabled', !store.canUndo);
  $('redo').toggleAttribute('disabled', !store.canRedo);
  $('dirtyDot').hidden = !d;
  $('compare').toggleAttribute('disabled', !d);
}

async function save() {
  try {
    const where = await store.save();
    setStatus(`saved · ${where}`);
  } catch (err) {
    setStatus(`not saved: ${String((err as Error).message ?? err)}`);
  }
}

function wireEditing() {
  const ctx: StudioCtx = {
    store,
    film: () => film,
    format: formatKey,
    aspect: () => player.size.width / player.size.height,
    t: () => state.t,
    seek,
    redraw: () => (dirty = true),
    canvas: $<HTMLCanvasElement>('canvas'),
    reloadCards: () => {
      player.clearOverlays();
      rebuild();
    },
    status: setStatus,
  };
  const jobs = new JobsClient();
  shotsPanel = new ShotsPanel(ctx);
  shotsPanel.mount($('paneShots'));
  shotsPanel.wireViewport($<HTMLCanvasElement>('canvas'), () => !$('paneShots').hidden);
  cardPanel = new CardPanel(ctx, jobs);
  cardPanel.mount($('paneCard'));
  if (HOSTED) {
    void fetch(assetUrl('deliveries.json'))
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => [])
      .then((list) => new HostedRenderPanel(ctx, list, () => savedWhere).mount($('paneRender')));
    setStatus(`changes save to ${savedWhere}`);
  } else new RenderPanel(ctx, jobs).mount($('paneRender'));

  store.onChange((why, key) => {
    rebuild();
    if (why === 'save') rebuildSaved();
    if (compare && !store.dirty) setCompare(false);
    if (why === 'load') {
      buildInspector();
      shotsPanel?.render();
      cardPanel?.render();
      if (mixer && JSON.stringify(mixer.mix) !== JSON.stringify(store.draft.mix ?? {})) void mixer.load(store.draft.mix ?? {});
    } else if (why === 'change') {
      // A value being dragged or typed keeps its input; anything structural redraws the panel.
      if (/^(pose|drag|dolly|lens|breath)/.test(key)) shotsPanel?.syncValues();
      else if (/^(shot|$)/.test(key)) shotsPanel?.render();
      else shotsPanel?.refreshReadouts();
    } else if (why === 'save') {
      if (JSON.stringify(store.draft.camera ?? {}) !== scoreCamera) {
        setStatus('saved · re-rendering the score for the new camera…');
        void renderScore().then(() => setStatus('saved · score re-rendered'));
      }
    }
    updateSaveUi();
    drawTimeline();
  });
  $('save').onclick = () => void save();
  $('compare').onclick = () => setCompare(!compare);
  window.addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement).tagName;
    if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey && tag !== 'INPUT' && tag !== 'SELECT') setCompare(!compare);
  });
  $('revert').onclick = () => store.revert();
  $('undo').onclick = () => store.undo();
  $('redo').onclick = () => store.redo();
  window.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;
    if (e.key === 's') {
      e.preventDefault();
      void save();
    } else if (e.key === 'z' && !e.shiftKey && (e.target as HTMLElement).tagName !== 'INPUT') {
      e.preventDefault();
      store.undo();
    } else if ((e.key === 'z' && e.shiftKey) || e.key === 'y') {
      e.preventDefault();
      store.redo();
    }
  });
  window.addEventListener('beforeunload', (e) => {
    if (store.dirty) e.preventDefault();
  });
  updateSaveUi();
}

function webglWorks(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

/** The gain that brings a buffer's peak to -1 dBFS. */
function peakGain(buf: AudioBuffer | undefined): number {
  if (!buf) return 1;
  let peak = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) for (const v of buf.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  return peak > 0 ? Math.pow(10, -1 / 20) / peak : 1;
}

function resize() {
  const fmt = formats[state.format];
  player.setSize(Math.round(fmt.width * state.res), Math.round(fmt.height * state.res));
  $('vpInfo').textContent = `${film.id.toUpperCase()} · ${fmt.width}×${fmt.height} @ ${Math.round(state.res * 100)}%`;
  dirty = true;
  saveHash();
  drawTimeline();
}

// ---------------------------------------------------------------- playback

function now(): number {
  if (!state.playing) return state.t;
  const clock = audioCtx && (source || playingStems) ? audioCtx.currentTime : performance.now() / 1000;
  return playStart.t + (clock - playStart.clock);
}

function play() {
  if (state.playing) return pause();
  if (state.t >= film.duration - 1 / film.fps) state.t = 0;
  state.playing = true;
  $('play').textContent = '❚❚';
  player.setQuality('draft');
  const stemsReady = !!mixer && (film.score?.tracks ?? []).every((tr) => audio[`stem-${tr.id}`]);
  if (audio.mix && !state.muted) {
    audioCtx ??= new AudioContext({ sampleRate: audio.mix.sampleRate });
    if (stemsReady && mixer) {
      // The mixer plays the stems live (faders, mutes, solos heard at once).
      const at = mixer.start(audioCtx, state.t, previewGain);
      playingStems = true;
      source = null;
      playStart = { t: state.t, clock: at };
    } else {
      source = audioCtx.createBufferSource();
      source.buffer = audio.mix;
      const g = audioCtx.createGain();
      g.gain.value = previewGain;
      source.connect(g).connect(audioCtx.destination);
      source.start(0, state.t);
      playingStems = false;
      playStart = { t: state.t, clock: audioCtx.currentTime };
    }
  } else {
    source = null;
    playStart = { t: state.t, clock: performance.now() / 1000 };
  }
}

function pause() {
  state.t = now();
  state.playing = false;
  $('play').textContent = '▶';
  source?.stop();
  source = null;
  mixer?.stop();
  playingStems = false;
  player.setQuality(state.quality);
  dirty = true;
  saveHash();
}

function seek(t: number) {
  const wasPlaying = state.playing;
  if (wasPlaying) pause();
  state.t = Math.min(film.duration, Math.max(0, t));
  dirty = true;
  saveHash();
  if (wasPlaying) play();
  shotsPanel?.refreshReadouts();
}

const stepFrames = (n: number) => seek((frameAt(film, state.t) + n) / film.fps);

function markerJump(dir: 1 | -1) {
  const ts = film.markers.map((m) => m.t).sort((a, b) => a - b);
  const eps = 0.5 / film.fps;
  const t = dir > 0 ? ts.find((x) => x > state.t + eps) : [...ts].reverse().find((x) => x < state.t - eps);
  seek(t ?? (dir > 0 ? film.duration : 0));
}

function wireTransport() {
  $('play').onclick = play;
  $('home').onclick = () => seek(0);
  $('back').onclick = () => stepFrames(-1);
  $('fwd').onclick = () => stepFrames(1);
  $('prevMark').onclick = () => markerJump(-1);
  $('nextMark').onclick = () => markerJump(1);
  $('loop').onclick = () => {
    state.loop = !state.loop;
    $('loop').classList.toggle('on', state.loop);
  };
  $<HTMLInputElement>('mute').onchange = (e) => {
    state.muted = (e.target as HTMLInputElement).checked;
    if (state.playing) {
      pause();
      play();
    }
  };
  window.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT') return;
    if (e.code === 'Space') {
      e.preventDefault();
      play();
    } else if (e.code === 'ArrowLeft') e.shiftKey ? markerJump(-1) : stepFrames(-1);
    else if (e.code === 'ArrowRight') e.shiftKey ? markerJump(1) : stepFrames(1);
    else if (e.code === 'Home') seek(0);
    else if (e.code === 'KeyL') $('loop').click();
  });
}

async function tick() {
  if (state.playing) {
    let t = now();
    if (t >= film.duration) {
      if (state.loop) {
        pause();
        state.t = 0;
        play();
        t = 0;
      } else {
        pause();
        state.t = film.duration - 1 / film.fps;
        t = state.t;
      }
    }
    if (state.playing) state.t = t;
    dirty = true;
  }
  if (dirty && !busy) {
    dirty = false;
    busy = true;
    const t0 = performance.now();
    try {
      // While playing: proxies, prefetched, never waiting on a frame (see FilmPlayer.renderAt).
      await player.renderAt(Math.min(state.t, film.duration - 1e-4), state.playing ? { live: true, onLate: () => (dirty = true) } : {});
    } catch (err) {
      console.error(err);
    }
    lastMs = performance.now() - t0;
    busy = false;
    // The readouts rebuild a few hundred DOM nodes: while playing, a few times a second is plenty.
    const nowMs = performance.now();
    if (!state.playing || nowMs - lastReadout > 200) {
      lastReadout = nowMs;
      updateReadouts();
    } else {
      updateClock();
      if (!$('paneMixer').hidden) mixer?.meters(rmsDb);
    }
  }
  drawTimeline();
  requestAnimationFrame(tick);
}

/** The clock alone (every frame while playing). */
function updateClock() {
  const f = frameAt(film, state.t);
  const s = Math.floor(f / film.fps);
  const pad = (n: number) => String(n).padStart(2, '0');
  $('tc').textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}:${pad(f % film.fps)}`;
  $('frameNo').textContent = String(f);
}

function updateReadouts() {
  const f = frameAt(film, state.t);
  const s = Math.floor(f / film.fps);
  const pad = (n: number) => String(n).padStart(2, '0');
  $('tc').textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}:${pad(f % film.fps)}`;
  $('frameNo').textContent = String(f);
  $('ms').textContent = `${Math.round(lastMs)} ms`;
  const m = [...film.markers].sort((a, b) => a.t - b.t).filter((x) => x.t <= state.t + 1e-6).pop();
  $('marker').textContent = m ? m.label : '—';
  $('marker').className = '';
  updateInspector();
}

// ---------------------------------------------------------------- inspector

function wireTabs() {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('.tabs button')];
  const show = (pane: string) => {
    for (const b of buttons) {
      b.classList.toggle('on', b.dataset.pane === pane);
      $(b.dataset.pane!).hidden = b.dataset.pane !== pane;
    }
    try {
      localStorage.setItem('studio.tab', pane);
    } catch {
      /* no storage here */
    }
  };
  for (const b of buttons)
    b.onclick = () => {
      show(b.dataset.pane!);
      // The tab now on screen catches up (only the visible one is kept current).
      if (player) updateInspector();
    };
  let remembered: string | null = null;
  try {
    remembered = localStorage.getItem('studio.tab');
  } catch {
    /* no storage here */
  }
  const want = hash.get('tab') ?? remembered ?? 'inspector';
  show(buttons.some((b) => b.dataset.pane === want) ? want : 'inspector');
}

function buildInspector() {
  const el = $('inspector');
  el.innerHTML = `
    <div class="label">Film camera · <span id="iFrame"></span></div>
    <h3>Lens</h3><div id="iLens"></div>
    <h3>Depth of field</h3><div id="iDof"></div>
    <h3>Film</h3><div id="iFilm"></div>
    <h3>Look</h3><div id="iSliders"></div>
    <button class="btn" id="resetOverrides">Reset the look to the film's</button>
    <div class="note">The sliders multiply the film's own look over the whole film and are saved with it (Save, top right). Double-click a slider to reset it. ƒ: driven by the film's functions of t (shotAt / lookAt). No keyframes.</div>
  `;
  const sl = $('iSliders');
  for (const s of SLIDERS) {
    const row = document.createElement('label');
    row.className = 'slider';
    const v = store.draft.look?.[s.key] ?? s.def;
    row.innerHTML = `<span>${s.label}</span><input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${v}"><span>${v.toFixed(2)}</span>`;
    const input = row.querySelector('input') as HTMLInputElement;
    const out = row.lastElementChild as HTMLElement;
    input.oninput = () => {
      const v = Number(input.value);
      out.textContent = v.toFixed(2);
      store.change((d) => {
        d.look = { ...(d.look ?? {}), [s.key]: Math.abs(v - s.def) < 1e-4 ? undefined : v };
      }, `look.${s.key}`);
    };
    input.ondblclick = () => {
      input.value = String(s.def);
      input.oninput?.(new Event('input'));
    };
    sl.appendChild(row);
  }
  $('resetOverrides').onclick = () => {
    store.change((d) => delete d.look);
    buildInspector();
  };
}

function kv(label: string, value: string, f = true) {
  return `<div class="kv"><span>${label}</span><b class="${f ? 'f' : ''}">${value}</b></div>`;
}

function updateInspector() {
  // Only the tab on screen is kept up to date.
  if (!$('paneMixer').hidden) mixer?.meters(rmsDb);
  if ($('inspector').hidden) return;
  const t = state.t;
  const { width, height } = player.size;
  const shot = film.shotAt(t, width / height);
  const look = film.lookAt(t);
  $('iFrame').textContent = `frame ${frameAt(film, t)}`;
  $('iLens').innerHTML =
    kv('Focal length', `${shot.focalLength.toFixed(1)} mm`) +
    kv('Field of view', `${Stage.fovOf(shot.focalLength, width / height).toFixed(1)}°`) +
    kv('Distance', `${Math.round(shot.distance).toLocaleString()} pt`) +
    kv('Elevation', `${shot.elevation.toFixed(1)}°`) +
    kv('Azimuth', `${shot.azimuth.toFixed(1)}°`) +
    kv('Roll', `${shot.roll.toFixed(1)}°`) +
    kv('Target', `${shot.target.x.toFixed(0)}, ${shot.target.y.toFixed(0)} pt`);
  $('iDof').innerHTML =
    kv('Focus distance', `${Math.round(shot.focus ?? shot.distance).toLocaleString()} pt`) +
    kv('Blur', shot.blur.toFixed(3)) +
    kv('In focus', `± ${(look.inFocus * 100).toFixed(1)}%`, false) +
    kv('Max blur', `${(look.maxBlur * 100).toFixed(1)}% of frame`, false) +
    kv('Samples', `${QUALITY[state.playing ? 'draft' : state.quality].taps} · golden-angle spiral`, false);
  $('iFilm').innerHTML =
    kv('Exposure', look.exposure.toFixed(2)) +
    kv('Bloom', look.bloom.toFixed(2)) +
    kv('Shoulder', `knee ${look.shoulder.toFixed(2)}`, false) +
    kv('Vignette', look.vignette.toFixed(2)) +
    kv('Grain', look.grain.toFixed(3)) +
    kv('Key light', `${Math.round(look.light.x)}, ${Math.round(look.light.y)} · σ ${Math.round(look.light.sigma)}`) +
    kv('Fade', look.fade.toFixed(2)) +
    kv('Set', (look.set ?? 1).toFixed(2)) +
    kv('Studio', look.studio ? `glass ${look.studio.glass.toFixed(2)} · frame ${look.studio.metal.toFixed(2)} · turned ${look.studio.turn.toFixed(0)}°` : 'none') +
    kv('Output', `${width}×${height} · ${film.fps} fps`, false);
}

function rmsDb(buf: AudioBuffer | undefined, t: number): number {
  if (!buf) return -Infinity;
  const sr = buf.sampleRate;
  const a = Math.max(0, Math.floor((t - 0.025) * sr));
  const b = Math.min(buf.length, Math.floor((t + 0.025) * sr));
  let s = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = a; i < b; i++) s += d[i] * d[i];
  }
  const n = (b - a) * buf.numberOfChannels;
  return n > 0 ? 10 * Math.log10(s / n + 1e-12) : -Infinity;
}

// ---------------------------------------------------------------- timeline

const GUTTER = 120;
const peaksCache = new Map<string, Float32Array>();

/** Where the Shots lane sits on the timeline (set while drawing). */
let shotsLane = { top: 0, h: 0 };

function wireTimeline() {
  const cv = $<HTMLCanvasElement>('tl');
  let drag = false;
  let moving: { id: string; t0: number } | null = null;
  const toT = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    return ((e.clientX - r.left - GUTTER) / (r.width - GUTTER - 16)) * film.duration;
  };
  const snap = (t: number) => Math.round(Math.max(0, Math.min(film.duration, t)) * film.fps) / film.fps;
  cv.onpointerdown = (e) => {
    cv.setPointerCapture(e.pointerId);
    const r = cv.getBoundingClientRect();
    const y = e.clientY - r.top;
    const shots = film.camera?.shots(formatKey()) ?? [];
    if (y >= shotsLane.top && y < shotsLane.top + shotsLane.h && shots.length) {
      // On the Shots lane: grab a shot's start (its left edge) to retime it, or click a shot to select it.
      const px = (t: number) => GUTTER + (t / film.duration) * (r.width - GUTTER - 16);
      const x = e.clientX - r.left;
      const edge = shots.findIndex((sh, i) => i > 0 && Math.abs(px(sh.at) - x) < 5);
      if (edge > 0) {
        moving = { id: shots[edge].id, t0: shots[edge].at };
        return;
      }
      const t = toT(e);
      const i = Math.max(0, shots.filter((sh) => sh.at <= t).length - 1);
      document.querySelector<HTMLButtonElement>('.tabs button[data-pane="paneShots"]')?.click();
      shotsPanel?.select(shots[i].id, false);
      seek(t);
      return;
    }
    drag = true;
    seek(toT(e));
  };
  cv.onpointermove = (e) => {
    if (moving) {
      const t = snap(toT(e));
      shotsPanel?.patchShot(moving.id, { at: t }, `retime.${moving.id}`);
      seek(t);
    } else if (drag) seek(toT(e));
  };
  cv.onpointerup = () => {
    if (moving) shotsPanel?.render();
    drag = false;
    moving = null;
  };
  window.addEventListener('resize', () => {
    peaksCache.clear();
    touchTimeline();
    drawTimeline();
  });
}

function peaks(id: string, buf: AudioBuffer, cols: number): Float32Array {
  const key = `${id}:${cols}`;
  let p = peaksCache.get(key);
  if (p) return p;
  p = new Float32Array(cols);
  const d0 = buf.getChannelData(0);
  const d1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : d0;
  const per = buf.length / cols;
  for (let c = 0; c < cols; c++) {
    let m = 0;
    const a = Math.floor(c * per);
    const b = Math.min(buf.length, Math.floor((c + 1) * per));
    for (let i = a; i < b; i += 4) m = Math.max(m, Math.abs(d0[i]), Math.abs(d1[i]));
    p[c] = m;
  }
  peaksCache.set(key, p);
  return p;
}

/**
 * The timeline is drawn in two layers: its lanes (markers, cues, shots, the
 * dolly, the score and every stem: thousands of marks) into an offscreen
 * canvas, only when what they show changes, and, every frame, that layer
 * plus the playhead. Redrawing the lanes on every frame of playback cost
 * more than the picture.
 */
let tlLayer: HTMLCanvasElement | null = null;
let tlKey = '';
/** Bumped whenever what the lanes show changes (the film, the audio, the mix). */
let tlVersion = 0;
const touchTimeline = () => void tlVersion++;

function drawTimeline() {
  if (!film) return;
  const cv = $<HTMLCanvasElement>('tl');
  const dpr = devicePixelRatio || 1;
  const W = cv.clientWidth;
  const H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
  }
  const key = [W, H, dpr, tlVersion, compare, shotsPanel?.selected ?? '', formatKey(), mixer?.audibleKey() ?? '', Object.keys(audio).length].join('|');
  if (!tlLayer || key !== tlKey) {
    tlLayer ??= document.createElement('canvas');
    tlLayer.width = cv.width;
    tlLayer.height = cv.height;
    const lg = tlLayer.getContext('2d') as CanvasRenderingContext2D;
    lg.setTransform(dpr, 0, 0, dpr, 0, 0);
    lg.clearRect(0, 0, W, H);
    drawTimelineLanes(lg, W, H);
    tlKey = key;
  }
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  g.drawImage(tlLayer, 0, 0);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Playhead.
  const X = (t: number) => GUTTER + (t / film.duration) * (W - 16 - GUTTER);
  const px = X(state.playing ? now() : state.t);
  g.fillStyle = '#ff6a2b';
  g.fillRect(px - 0.5, 0, 1.5, H);
  g.beginPath();
  g.moveTo(px - 5, 0);
  g.lineTo(px + 5, 0);
  g.lineTo(px, 7);
  g.fill();
}

function drawTimelineLanes(g: CanvasRenderingContext2D, W: number, H: number) {
  const x0 = GUTTER;
  const x1 = W - 16;
  const X = (t: number) => x0 + (t / film.duration) * (x1 - x0);
  const mono = '9px Mono, monospace';
  const label = (text: string, y: number, color = '#a1a1a8', sub?: string) => {
    g.fillStyle = color;
    g.font = '500 11px Archivo, sans-serif';
    g.fillText(text, 12, y);
    if (sub) {
      g.fillStyle = '#6a6a72';
      g.font = mono;
      g.fillText(sub, 12, y + 12);
    }
  };

  // Rows.
  const tracks = film.score?.tracks ?? [];
  const rows: { id: string; h: number }[] = [
    { id: 'ruler', h: 22 },
    { id: 'markers', h: 20 },
    { id: 'cues', h: 22 },
    { id: 'shots', h: 26 },
    { id: 'camera', h: 30 },
    { id: 'mix', h: 34 },
    ...tracks.map((tr) => ({ id: `stem-${tr.id}`, h: Math.max(16, (H - 22 - 20 - 22 - 26 - 30 - 34 - 8) / (tracks.length + 1)) })),
    { id: 'stem-reverb', h: Math.max(16, (H - 22 - 20 - 22 - 26 - 30 - 34 - 8) / (tracks.length + 1)) },
  ];
  let y = 0;
  for (const row of rows) {
    const top = y;
    const mid = top + row.h / 2;
    g.fillStyle = 'rgba(255,255,255,0.04)';
    g.fillRect(0, top + row.h - 1, W, 1);
    if (row.id === 'ruler') {
      g.font = mono;
      g.fillStyle = '#6a6a72';
      for (let s = 0; s <= film.duration; s++) {
        const x = X(s);
        g.fillRect(x, top + 14, 1, 8);
        if (s % 2 === 0) g.fillText(`${s}s`, x + 3, top + 12);
      }
      for (let f = 0; f <= frameCount(film); f += film.fps / 4) g.fillRect(X(f / film.fps), top + 19, 1, 3);
      label('Timeline', top + 15, '#6a6a72');
    } else if (row.id === 'markers') {
      label('Markers', top + 14);
      g.font = mono;
      for (const m of film.markers) {
        const x = X(m.t);
        g.fillStyle = 'rgba(255,255,255,0.12)';
        g.fillRect(x, top + 2, 1, row.h - 4);
        g.fillStyle = '#d0d0d6';
        g.fillText(m.label, x + 4, top + 14);
      }
    } else if (row.id === 'cues') {
      label('Cues', top + 15);
      for (const c of film.cues) {
        const x = X(c.t);
        g.fillStyle = c.kind === 'tap' ? '#ff6a2b' : c.kind === 'key' ? '#f2f2f2' : '#6a6a72';
        g.beginPath();
        g.arc(x, mid, c.kind === 'tap' ? 4 : 3, 0, Math.PI * 2);
        g.fill();
      }
    } else if (row.id === 'shots') {
      shotsLane = { top, h: row.h };
      label('Shots', top + 12, '#a1a1a8', formatKey());
      const shots = film.camera?.shots(formatKey()) ?? [];
      shots.forEach((sh, i) => {
        const a = X(sh.at);
        const b = X(shots[i + 1]?.at ?? film.duration);
        const on = sh.id === shotsPanel?.selected;
        g.fillStyle = on ? 'rgba(255,106,43,0.28)' : i % 2 ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.12)';
        g.fillRect(a + 1, top + 3, Math.max(1, b - a - 2), row.h - 6);
        const glide = sh.glide ?? 0;
        if (glide > 0) {
          // A glide in: the camera moves over this stretch.
          g.fillStyle = 'rgba(255,255,255,0.16)';
          const w = X(sh.at + glide) - a;
          for (let k = 0; k < w; k += 4) g.fillRect(a + 1 + k, top + 3, 1.5, row.h - 6);
        } else if (i > 0) {
          g.fillStyle = '#d0d0d6';
          g.fillRect(a - 0.5, top + 1, 1.5, row.h - 2);
        }
        g.save();
        g.beginPath();
        g.rect(a + 1, top, Math.max(0, b - a - 4), row.h);
        g.clip();
        g.fillStyle = on ? '#ffd2bf' : '#d0d0d6';
        g.font = '500 10px Archivo, sans-serif';
        g.fillText(sh.label ?? sh.id, a + 5, top + row.h / 2 + 3.5);
        g.restore();
      });
    } else if (row.id === 'camera') {
      label('Dolly', top + 14, '#a1a1a8', 'log distance');
      g.strokeStyle = '#d0d0d6';
      g.lineWidth = 1.2;
      g.beginPath();
      const lo = Math.log(30);
      const hi = Math.log(3000);
      for (let px = x0; px <= x1; px += 2) {
        const t = ((px - x0) / (x1 - x0)) * film.duration;
        const d = film.shotAt(t).distance;
        const yy = top + row.h - 4 - ((Math.log(d) - lo) / (hi - lo)) * (row.h - 8);
        px === x0 ? g.moveTo(px, yy) : g.lineTo(px, yy);
      }
      g.stroke();
    } else {
      const isMix = row.id === 'mix';
      const tr = tracks.find((x) => `stem-${x.id}` === row.id);
      const color = isMix ? '#bdbdc4' : tr?.color ?? '#8b8bd8';
      label(isMix ? 'Score' : tr?.label ?? 'Reverb', top + Math.min(14, row.h - 3), isMix ? '#f2f2f2' : '#a1a1a8');
      const buf = audio[row.id];
      if (buf) {
        const cols = Math.max(1, Math.floor(x1 - x0));
        const p = peaks(row.id, buf, cols);
        // Stems are drawn to their own peak (display only) so quiet tracks stay readable.
        let pk = 0;
        for (const v of p) pk = Math.max(pk, v);
        const norm = isMix || pk <= 0 ? 1 : 0.9 / pk;
        g.fillStyle = color;
        // A muted track (or one outside a solo) is drawn faint.
        g.globalAlpha = isMix ? 0.75 : mixer && tr && !mixer.audible(tr.id) ? 0.18 : 0.85;
        for (let c = 0; c < cols; c++) {
          const a = Math.min(1, p[c] * norm) * (row.h / 2 - 2);
          g.fillRect(x0 + c, mid - a, 1, Math.max(0.5, a * 2));
        }
        g.globalAlpha = 1;
      } else {
        g.fillStyle = '#45454b';
        g.font = mono;
        g.fillText(film.score ? 'rendering…' : 'no score', x0 + 6, mid + 3);
      }
    }
    y += row.h;
  }
}

boot().catch((err) => {
  console.error(err);
  if (String(err?.message) === 'no WebGL') return;
  document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:auto 0 0 0;color:#f66;padding:12px">${String(err?.stack ?? err)}</pre>`);
});
