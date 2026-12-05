/**
 * The studio: live preview of any film at any instant, scrubbable, with the
 * score in sync, the camera and look values at the playhead, and the look
 * sliders for tuning without re-rendering. What you see here is the same code
 * the headless render runs (engine/player.ts), at a lower quality.
 */
import { formats, frameAt, frameCount, type Film, type FormatName, type Look } from '../core/film';
import { renderScoreBuffers } from '../engine/audio/score-engine';
import { filmIds, loadFilm } from '../engine/films';
import { FilmPlayer } from '../engine/player';
import { QUALITY } from '../engine/post';
import { Stage } from '../engine/stage';
import { Mixer } from './mixer';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------------------------------------------------------------- state

const hash = new URLSearchParams(location.hash.slice(1));
const state = {
  filmId: hash.get('film') ?? filmIds[0],
  t: Number(hash.get('t') ?? 0),
  format: (hash.get('format') ?? '16:9') as FormatName,
  quality: (hash.get('q') ?? 'preview') as keyof typeof QUALITY,
  res: Number(hash.get('res') ?? 0.5),
  playing: false,
  loop: false,
  muted: false,
};

/** Look overrides from the sliders: multipliers (×) or replacements, applied over the film's lookAt(t). */
const OVERRIDES_KEY = 'studio.overrides';
const overrides: Record<string, number> = JSON.parse(localStorage.getItem(OVERRIDES_KEY) ?? '{}');
const SLIDERS: { key: string; label: string; min: number; max: number; step: number; def: number; mode: 'mul' | 'set' }[] = [
  { key: 'exposure', label: 'Exposure ×', min: 0.3, max: 2.5, step: 0.01, def: 1, mode: 'mul' },
  { key: 'bloom', label: 'Bloom ×', min: 0, max: 3, step: 0.01, def: 1, mode: 'mul' },
  { key: 'grain', label: 'Grain ×', min: 0, max: 3, step: 0.01, def: 1, mode: 'mul' },
  { key: 'vignette', label: 'Vignette ×', min: 0, max: 2, step: 0.01, def: 1, mode: 'mul' },
  { key: 'aberration', label: 'Aberration ×', min: 0, max: 4, step: 0.01, def: 1, mode: 'mul' },
  { key: 'blur', label: 'Blur ×', min: 0, max: 3, step: 0.01, def: 1, mode: 'mul' },
  { key: 'pixelMask', label: 'Pixel mask ×', min: 0, max: 1, step: 0.01, def: 1, mode: 'mul' },
  { key: 'lightGain', label: 'Key light ×', min: 0, max: 3, step: 0.01, def: 1, mode: 'mul' },
];

let film: Film;
let wrapped: Film;
let player: FilmPlayer;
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

function saveHash() {
  const h = new URLSearchParams({ film: state.filmId, t: state.t.toFixed(3), format: state.format, q: state.quality, res: String(state.res) });
  history.replaceState(null, '', `#${h}`);
}

function wrapFilm(f: Film): Film {
  const o = (k: string) => overrides[k] ?? 1;
  return {
    ...f,
    shotAt: (t, aspect) => {
      const s = f.shotAt(t, aspect);
      return { ...s, blur: s.blur * o('blur') };
    },
    lookAt: (t) => {
      const l: Look = f.lookAt(t);
      return {
        ...l,
        exposure: l.exposure * o('exposure'),
        bloom: l.bloom * o('bloom'),
        grain: l.grain * o('grain'),
        vignette: Math.min(1, l.vignette * o('vignette')),
        aberration: l.aberration * o('aberration'),
        pixelMask: l.pixelMask * o('pixelMask'),
        light: { ...l.light, gain: l.light.gain * o('lightGain') },
      };
    },
  };
}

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

  film = await loadFilm(state.filmId);
  wrapped = wrapFilm(film);
  const fmt = formats[state.format];
  player = await FilmPlayer.create($<HTMLCanvasElement>('canvas'), wrapped, {
    width: Math.round(fmt.width * state.res),
    height: Math.round(fmt.height * state.res),
    quality: QUALITY[state.quality],
  });
  $('fpsLabel').textContent = String(film.fps);
  $('frameTotal').textContent = String(frameCount(film));
  document.title = `studio · ${film.title}`;

  wireTransport();
  wireTimeline();
  wireTabs();
  buildInspector();
  resize();
  requestAnimationFrame(tick);

  if (film.score) {
    mixer = new Mixer({
      film,
      audio,
      now,
      playing: () => state.playing,
      restart: () => {
        pause();
        play();
      },
      changed: () => {
        peaksCache.clear();
        dirty = true;
      },
    });
    mixer.mount($('paneMixer'));
    const t0 = performance.now();
    Object.assign(audio, await renderScoreBuffers(film, { only: ['mix'], mix: mixer.overrides }));
    previewGain = peakGain(audio.mix);
    console.log(`score: mix in ${Math.round(performance.now() - t0)} ms`);
    // Per track: the dry stem and its own reverb return (the mixer plays these live); the summed return for its lane.
    const stems = [...film.score.tracks.flatMap((tr) => [`stem-${tr.id}`, `wet-${tr.id}`]), 'stem-reverb'];
    Object.assign(audio, await renderScoreBuffers(film, { stems: true, only: stems, mix: { takes: mixer.overrides.takes ?? {} } }));
    peaksCache.clear();
    dirty = true; // the meters read the stems: refresh them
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
      await player.renderAt(Math.min(state.t, film.duration - 1e-4));
    } catch (err) {
      console.error(err);
    }
    lastMs = performance.now() - t0;
    busy = false;
    updateReadouts();
  }
  drawTimeline();
  requestAnimationFrame(tick);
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
    localStorage.setItem('studio.tab', pane);
  };
  for (const b of buttons) b.onclick = () => show(b.dataset.pane!);
  show(hash.get('tab') ?? localStorage.getItem('studio.tab') ?? 'inspector');
}

function buildInspector() {
  const el = $('inspector');
  el.innerHTML = `
    <div class="label">Film camera · <span id="iFrame"></span></div>
    <h3>Lens</h3><div id="iLens"></div>
    <h3>Depth of field</h3><div id="iDof"></div>
    <h3>Film</h3><div id="iFilm"></div>
    <h3>Look</h3><div id="iSliders"></div>
    <button class="btn" id="copyOverrides">Copy overrides as JSON</button>
    <button class="btn" id="resetOverrides">Reset overrides</button>
    <div class="note">ƒ: driven by the film's functions of t (shotAt / lookAt). No keyframes.</div>
  `;
  const sl = $('iSliders');
  for (const s of SLIDERS) {
    const row = document.createElement('label');
    row.className = 'slider';
    const v = overrides[s.key] ?? s.def;
    row.innerHTML = `<span>${s.label}</span><input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${v}"><span>${v.toFixed(2)}</span>`;
    const input = row.querySelector('input') as HTMLInputElement;
    const out = row.lastElementChild as HTMLElement;
    input.oninput = () => {
      overrides[s.key] = Number(input.value);
      out.textContent = Number(input.value).toFixed(2);
      localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides));
      dirty = true;
    };
    input.ondblclick = () => {
      input.value = String(s.def);
      input.oninput?.(new Event('input'));
    };
    sl.appendChild(row);
  }
  $('copyOverrides').onclick = () => navigator.clipboard.writeText(JSON.stringify(overrides, null, 2));
  $('resetOverrides').onclick = () => {
    for (const k of Object.keys(overrides)) delete overrides[k];
    localStorage.removeItem(OVERRIDES_KEY);
    buildInspector();
    dirty = true;
  };
}

function kv(label: string, value: string, f = true) {
  return `<div class="kv"><span>${label}</span><b class="${f ? 'f' : ''}">${value}</b></div>`;
}

function updateInspector() {
  const t = state.t;
  const { width, height } = player.size;
  const shot = wrapped.shotAt(t, width / height);
  const look = wrapped.lookAt(t);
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
    kv('Output', `${width}×${height} · ${film.fps} fps`, false);
  mixer?.meters(rmsDb);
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

function wireTimeline() {
  const cv = $<HTMLCanvasElement>('tl');
  let drag = false;
  const toT = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    return ((e.clientX - r.left - GUTTER) / (r.width - GUTTER - 16)) * film.duration;
  };
  cv.onpointerdown = (e) => {
    drag = true;
    cv.setPointerCapture(e.pointerId);
    seek(toT(e));
  };
  cv.onpointermove = (e) => drag && seek(toT(e));
  cv.onpointerup = () => (drag = false);
  window.addEventListener('resize', () => {
    peaksCache.clear();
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
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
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
    { id: 'camera', h: 34 },
    { id: 'mix', h: 36 },
    ...tracks.map((tr) => ({ id: `stem-${tr.id}`, h: Math.max(18, (H - 22 - 20 - 22 - 34 - 36 - 8) / (tracks.length + 1)) })),
    { id: 'stem-reverb', h: Math.max(18, (H - 22 - 20 - 22 - 34 - 36 - 8) / (tracks.length + 1)) },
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

  // Playhead.
  const px = X(state.playing ? now() : state.t);
  g.fillStyle = '#ff6a2b';
  g.fillRect(px - 0.5, 0, 1.5, H);
  g.beginPath();
  g.moveTo(px - 5, 0);
  g.lineTo(px + 5, 0);
  g.lineTo(px, 7);
  g.fill();
}

boot().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:auto 0 0 0;color:#f66;padding:12px">${String(err?.stack ?? err)}</pre>`);
});
