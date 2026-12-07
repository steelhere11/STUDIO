/**
 * The studio's editing panels: Shots (the shot list and each framing, with
 * direct manipulation in the picture), Card (the end card's words) and Render
 * (start a draft, review copy or finals; see what was delivered). Every
 * change goes into the film's edits (store.ts); Save writes edits.json.
 */
import * as THREE from 'three';

import { EASE_NAMES, type EaseName, type FilmEdits, type FormatCameraEdits, type FormatKey, type PoseEdit, type ShotSpec } from '../core/edits';
import type { Film } from '../core/film';
import { coverage } from '../engine/framing';
import { missedTargets, motionStats, TARGETS } from '../engine/motion';
import { placeCamera } from '../engine/stage';
import { HOSTED } from '../engine/assets';
import { prune, type EditsStore } from './store';

export interface StudioCtx {
  store: EditsStore;
  film(): Film;
  format(): FormatKey;
  aspect(): number;
  t(): number;
  seek(t: number): void;
  /** The picture must redraw. */
  redraw(): void;
  canvas: HTMLCanvasElement;
  /** The card textures must reload. */
  reloadCards(): void;
  status(msg: string): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fmtS = (t: number) => `${t.toFixed(2)} s`;

// ---------------------------------------------------------------- shots

const POSE_FIELDS: { key: keyof PoseEdit; label: string; min: number; max: number; step: number; unit: string }[] = [
  { key: 'x', label: 'Aim across', min: -50, max: 443, step: 1, unit: 'pt' },
  { key: 'y', label: 'Aim down', min: -50, max: 902, step: 1, unit: 'pt' },
  { key: 'distance', label: 'Distance', min: 40, max: 2400, step: 1, unit: 'pt' },
  { key: 'focalLength', label: 'Lens', min: 18, max: 120, step: 0.5, unit: 'mm' },
  { key: 'azimuth', label: 'Azimuth', min: -60, max: 60, step: 0.5, unit: '°' },
  { key: 'elevation', label: 'Elevation', min: 25, max: 89, step: 0.5, unit: '°' },
  { key: 'roll', label: 'Roll', min: -20, max: 20, step: 0.25, unit: '°' },
  { key: 'blur', label: 'Blur', min: 0, max: 0.2, step: 0.002, unit: '' },
];

export class ShotsPanel {
  selected: string | null = null;
  private el: HTMLElement | null = null;
  private statsTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private ctx: StudioCtx) {}

  private fe(d: FilmEdits = this.ctx.store.draft): FormatCameraEdits {
    const f = this.ctx.format();
    d.camera ??= {};
    d.camera[f] ??= {};
    return d.camera[f]!;
  }

  shots(): ShotSpec[] {
    return this.ctx.film().camera?.shots(this.ctx.format()) ?? [];
  }

  /** The shot under the playhead. */
  current(): ShotSpec | undefined {
    const cam = this.ctx.film().camera;
    if (!cam) return undefined;
    return cam.shots(this.ctx.format())[cam.shotIndexAt(this.ctx.t(), this.ctx.aspect())];
  }

  private isAdded(id: string) {
    return !!this.ctx.store.draft.camera?.[this.ctx.format()]?.added?.some((s) => s.id === id);
  }

  /** Patch a shot: an added shot is changed in place, the film's own through `shots[id]`. */
  patchShot(id: string, patch: Partial<ShotSpec> & { removed?: boolean }, key?: string) {
    this.ctx.store.change((d) => {
      const fe = this.fe(d);
      const added = fe.added?.find((s) => s.id === id);
      if (added) {
        if (patch.removed) fe.added = fe.added!.filter((s) => s.id !== id);
        else Object.assign(added, patch);
      } else {
        fe.shots ??= {};
        fe.shots[id] = { ...(fe.shots[id] ?? {}), ...patch };
      }
    }, key ?? `shot.${id}.${Object.keys(patch).join(',')}`);
  }

  /** Set a pose's values (all of them: a pose edit is the pose as you see it). */
  setPose(name: string, values: Required<PoseEdit>, key = `pose.${name}`) {
    const r = (v: number, k: number) => Math.round(v * k) / k;
    const v = values;
    this.ctx.store.change((d) => {
      const fe = this.fe(d);
      fe.poses ??= {};
      fe.poses[name] = { x: r(v.x, 10), y: r(v.y, 10), distance: r(v.distance, 10), azimuth: r(v.azimuth, 100), elevation: r(v.elevation, 100), roll: r(v.roll, 100), focalLength: r(v.focalLength, 10), blur: r(v.blur, 10000) };
    }, key);
  }

  poseValues(name: string): Required<PoseEdit> {
    const p = this.ctx.film().camera!.pose(name, this.ctx.aspect());
    return { x: p.target.x, y: p.target.y, distance: p.distance, azimuth: p.azimuth, elevation: p.elevation, roll: p.roll, focalLength: p.focalLength, blur: p.blur };
  }

  select(id: string | null, seek = true) {
    this.selected = id;
    const s = this.shots().find((x) => x.id === id);
    if (s && seek) {
      const list = this.shots();
      const next = list[list.indexOf(s) + 1]?.at ?? this.ctx.film().duration;
      const holdStart = s.at + (s.glide ?? 0);
      this.ctx.seek(Math.min(next - 1 / 48, holdStart + Math.max(0, next - holdStart) * 0.4));
    }
    this.render();
  }

  mount(el: HTMLElement) {
    this.el = el;
    this.render();
  }

  /** Re-draw the panel (after any change). */
  render() {
    const el = this.el;
    if (!el) return;
    const film = this.ctx.film();
    const cam = film.camera;
    if (!cam) {
      el.innerHTML = `<div class="note">This film's camera is not a shot list, so its shots can't be edited here yet.</div>`;
      return;
    }
    const f = this.ctx.format();
    const shots = cam.shots(f);
    const names = cam.poseNames(f).sort();
    const cur = this.current();
    if (!this.selected || !shots.some((s) => s.id === this.selected)) this.selected = cur?.id ?? shots[0]?.id ?? null;
    const sel = shots.find((s) => s.id === this.selected);
    const fe = this.ctx.store.draft.camera?.[f] ?? {};
    const opt = (v: string, cur?: string | null) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(v)}</option>`;
    const rows = shots
      .map((s, i) => {
        const next = shots[i + 1]?.at ?? film.duration;
        const edited = !!fe.shots?.[s.id] || this.isAdded(s.id);
        return `
        <div class="sh-row${s.id === this.selected ? ' on' : ''}${s.id === cur?.id ? ' here' : ''}" data-id="${esc(s.id)}">
          <button class="sh-name" title="Select and go to this shot (${(next - s.at).toFixed(2)} s long)">${i + 1}. ${esc(s.label ?? s.id)}${edited ? ' <i class="ed">●</i>' : ''}</button>
          <label title="Starts at (film seconds)">at <input class="sh-at mono" type="number" step="0.05" min="0" max="${film.duration}" value="${s.at.toFixed(2)}"></label>
          <label title="0 = a cut; more = the camera glides in over that many seconds">in <input class="sh-glide mono" type="number" step="0.05" min="0" max="5" value="${(s.glide ?? 0).toFixed(2)}"></label>
          ${(s.glide ?? 0) > 0 || i === 0 ? '' : `<label title="0 = a hard cut; more = the shot before dissolves into this one over that many seconds">dissolve <input class="sh-dissolve mono" type="number" step="0.05" min="0" max="2" value="${(s.dissolve ?? 0).toFixed(2)}"></label>`}
          <button class="sh-x" title="Remove this shot">×</button>
          <select class="sh-pose" title="The frame it holds">${names.map((n) => opt(n, s.pose)).join('')}</select>
          <select class="sh-drift" title="A frame it creeps toward while it holds"><option value="">holds still</option>${names.map((n) => opt(n, s.drift ?? '').replace('>' + esc(n) + '<', '>→ ' + esc(n) + '<')).join('')}</select>
          ${(s.glide ?? 0) > 0 ? `<label class="sh-ease-l">glides in, easing <select class="sh-ease">${EASE_NAMES.map((e) => opt(e, s.ease ?? 'smoother')).join('')}</select></label>` : ''}
        </div>`;
      })
      .join('');
    const pv = sel ? this.poseValues(sel.pose) : null;
    const poseEdited = sel ? !!fe.poses?.[sel.pose] : false;
    el.innerHTML = `
      <div class="label">Shots · ${f} · <span class="sh-stats">measuring…</span></div>
      ${
        sel && pv
          ? `<h3>Frame «${esc(sel.pose)}» <span class="dim">· shot ${shots.indexOf(sel) + 1}${poseEdited ? ' · edited' : ''}</span></h3>
        <div class="note" style="margin-top:0">In the picture: drag to move the frame · scroll to go closer or farther · Shift+drag to circle around · Alt+drag to roll. The change applies to every shot that uses this frame, in ${f}.</div>
        <div class="sh-pose-fields">${POSE_FIELDS.map(
          (p) => `<label class="slider"><span>${p.label}</span><input type="range" data-k="${p.key}" min="${p.min}" max="${p.max}" step="${p.step}" value="${pv[p.key]}"><span>${(pv[p.key] as number).toFixed(p.step < 0.01 ? 3 : p.step < 1 ? 1 : 0)}${p.unit}</span></label>`,
        ).join('')}</div>
        <div class="sh-set dim"></div>
        <button class="btn sh-reset-pose"${poseEdited ? '' : ' disabled'}>Reset this frame to the film's</button>`
          : ''
      }
      <h3>Shots</h3>
      <div class="sh-list">${rows}</div>
      <button class="btn sh-add">Add a shot at the playhead (${fmtS(this.ctx.t())})</button>
      <h3>Hand-held breath</h3>
      <label class="slider"><span>Breath ×</span><input class="sh-breath" type="range" min="0" max="2" step="0.05" value="${fe.breath ?? 1}"><span>${(fe.breath ?? 1).toFixed(2)}</span></label>
      <button class="btn sh-reset-all">Reset all shots and frames (${f}) to the film's</button>
      <div class="note">Shots are per format: 16:9 and 9:16 have their own. Times are film seconds; the app's taps happen at fixed times (the markers), so cut on them or between them.</div>`;

    // Wire the list.
    for (const row of el.querySelectorAll<HTMLElement>('.sh-row')) {
      const id = row.dataset.id!;
      (row.querySelector('.sh-name') as HTMLElement).onclick = () => this.select(id);
      (row.querySelector('.sh-x') as HTMLElement).onclick = () => {
        if (shots.length <= 1) return;
        this.patchShot(id, { removed: true });
      };
      const num = (cls: string, k: 'at' | 'glide' | 'dissolve') => {
        const i = row.querySelector(cls) as HTMLInputElement | null;
        if (!i) return;
        i.onchange = () => {
          const v = Math.max(0, Math.min(film.duration, Number(i.value)));
          if (Number.isFinite(v)) this.patchShot(id, { [k]: Math.round(v * 1000) / 1000 });
        };
      };
      num('.sh-at', 'at');
      num('.sh-glide', 'glide');
      num('.sh-dissolve', 'dissolve');
      const ease = row.querySelector('.sh-ease') as HTMLSelectElement | null;
      if (ease) ease.onchange = () => this.patchShot(id, { ease: ease.value as EaseName });
      (row.querySelector('.sh-pose') as HTMLSelectElement).onchange = (e) => this.patchShot(id, { pose: (e.target as HTMLSelectElement).value });
      (row.querySelector('.sh-drift') as HTMLSelectElement).onchange = (e) => this.patchShot(id, { drift: (e.target as HTMLSelectElement).value || null });
    }
    (el.querySelector('.sh-add') as HTMLElement).onclick = () => this.addAtPlayhead();
    if (sel && pv) {
      for (const input of el.querySelectorAll<HTMLInputElement>('.sh-pose-fields input')) {
        input.oninput = () => {
          const k = input.dataset.k as keyof PoseEdit;
          const v = this.poseValues(sel.pose);
          this.setPose(sel.pose, { ...v, [k]: Number(input.value) }, `pose.${sel.pose}.${k}`);
        };
      }
      (el.querySelector('.sh-reset-pose') as HTMLElement).onclick = () =>
        this.ctx.store.change((d) => {
          delete this.fe(d).poses?.[sel.pose];
        });
    }
    const breath = el.querySelector('.sh-breath') as HTMLInputElement;
    breath.oninput = () =>
      this.ctx.store.change((d) => {
        const v = Number(breath.value);
        this.fe(d).breath = Math.abs(v - 1) < 1e-3 ? undefined : v;
      }, 'breath');
    (el.querySelector('.sh-reset-all') as HTMLElement).onclick = () =>
      this.ctx.store.change((d) => {
        if (d.camera) delete d.camera[f];
      });
    this.refreshReadouts();
  }

  /** A value changed (a slider or a drag in the picture): update the numbers in place, keep the inputs being dragged. */
  syncValues() {
    const el = this.el;
    const sel = this.shots().find((s) => s.id === this.selected);
    if (!el || !sel) return;
    const pv = this.poseValues(sel.pose);
    for (const input of el.querySelectorAll<HTMLInputElement>('.sh-pose-fields input')) {
      const k = input.dataset.k as keyof PoseEdit;
      const p = POSE_FIELDS.find((x) => x.key === k)!;
      if (document.activeElement !== input) input.value = String(pv[k]);
      const out = input.nextElementSibling as HTMLElement | null;
      if (out) out.textContent = `${(pv[k] as number).toFixed(p.step < 0.01 ? 3 : p.step < 1 ? 1 : 0)}${p.unit}`;
    }
    const breath = el.querySelector('.sh-breath') as HTMLInputElement | null;
    const b = this.ctx.store.draft.camera?.[this.ctx.format()]?.breath ?? 1;
    if (breath) {
      if (document.activeElement !== breath) breath.value = String(b);
      (breath.nextElementSibling as HTMLElement).textContent = b.toFixed(2);
    }
    this.refreshReadouts();
  }

  /** The motion numbers for this format and the set share at the playhead (cheap, but not on every pointer move). */
  refreshReadouts() {
    if (this.statsTimer) clearTimeout(this.statsTimer);
    this.statsTimer = setTimeout(() => {
      const el = this.el;
      if (!el) return;
      const film = this.ctx.film();
      const m = motionStats(film, this.ctx.aspect());
      const miss = missedTargets(m, film);
      const stats = el.querySelector('.sh-stats');
      if (stats)
        stats.innerHTML = `motion: mean ${m.mean.toFixed(2)} · fastest ${m.max.toFixed(2)} · moving ${(m.moving * 100).toFixed(0)}% · ${m.cuts} cuts ${
          miss.length ? `<b class="bad" title="${esc(miss.join('; '))} (targets: mean ≤ ${TARGETS.mean}, fastest ≤ ${TARGETS.max}, moving ≤ ${TARGETS.moving * 100}%)">✗ over target</b>` : '<b class="good">✓ calm</b>'
        }`;
      const shot = film.shotAt(this.ctx.t(), this.ctx.aspect());
      const c = coverage(film.screen, shot, this.ctx.aspect(), 24);
      const set = el.querySelector('.sh-set');
      if (set) set.innerHTML = `At the playhead: ${(c.screen * 100).toFixed(0)}% screen, ${((1 - c.screen) * 100).toFixed(1)}% set ${1 - c.screen > 0.05 ? '<b class="bad">· over 5%: the phone or the table shows</b>' : ''}`;
    }, 120);
  }

  /** A new shot at the playhead, holding a new frame that starts as exactly what the camera sees now. */
  addAtPlayhead() {
    const film = this.ctx.film();
    const cam = film.camera;
    if (!cam) return;
    const t = Math.round(this.ctx.t() * 48) / 48;
    const f = this.ctx.format();
    const p = film.shotAt(t, this.ctx.aspect());
    const taken = new Set([...cam.poseNames(f), ...cam.shots(f).map((s) => s.id)]);
    let n = 1;
    while (taken.has(`frame${n}`) || taken.has(`shot${n}`)) n++;
    const pose = `frame${n}`;
    const id = `shot${n}`;
    this.ctx.store.change((d) => {
      const fe = this.fe(d);
      fe.poses ??= {};
      fe.poses[pose] = { x: p.target.x, y: p.target.y, distance: p.distance, azimuth: p.azimuth, elevation: p.elevation, roll: p.roll, focalLength: p.focalLength, blur: p.blur };
      fe.added ??= [];
      fe.added.push({ id, label: `New shot ${n}`, at: t, pose });
    });
    this.selected = id;
    this.render();
  }

  // ---------------------------------------------------------------- the picture as a handle

  /** Drag the picture to move the selected frame (Shift: orbit, Alt: roll), scroll to dolly. */
  wireViewport(canvas: HTMLCanvasElement, active: () => boolean) {
    const cam = new THREE.PerspectiveCamera();
    const ray = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.6);
    let drag: { x: number; y: number; start: Required<PoseEdit>; pose: string; hit: THREE.Vector3 | null; mode: 'pan' | 'orbit' | 'roll' } | null = null;
    const hitAt = (e: PointerEvent, v: Required<PoseEdit>) => {
      const r = canvas.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = 1 - ((e.clientY - r.top) / r.height) * 2;
      const film = this.ctx.film();
      placeCamera(cam, film.screen, { target: { x: v.x, y: v.y }, distance: v.distance, azimuth: v.azimuth, elevation: v.elevation, roll: v.roll, focalLength: v.focalLength, blur: v.blur }, this.ctx.aspect());
      ray.setFromCamera(new THREE.Vector2(nx, ny), cam);
      return ray.ray.intersectPlane(plane, new THREE.Vector3());
    };
    const poseHere = () => {
      // The frame being edited is the one on screen (the selected shot's, if the playhead is in it).
      const cur = this.current();
      const sel = this.shots().find((s) => s.id === this.selected);
      return (cur && sel && cur.id === sel.id ? sel : cur)?.pose ?? null;
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (!active() || e.button !== 0) return;
      const pose = poseHere();
      if (!pose) return;
      const cur = this.current();
      if (cur && cur.id !== this.selected) {
        this.selected = cur.id;
        this.render();
      }
      const start = this.poseValues(pose);
      drag = { x: e.clientX, y: e.clientY, start, pose, hit: hitAt(e, start), mode: e.shiftKey ? 'orbit' : e.altKey ? 'roll' : 'pan' };
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const s = drag.start;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      let v = { ...s };
      if (drag.mode === 'orbit') v = { ...s, azimuth: Math.max(-60, Math.min(60, s.azimuth - dx * 0.15)), elevation: Math.max(25, Math.min(89, s.elevation + dy * 0.12)) };
      else if (drag.mode === 'roll') v = { ...s, roll: Math.max(-20, Math.min(20, s.roll + dx * 0.05)) };
      else if (drag.hit) {
        // Grab the screen: the point under the pointer stays under it.
        const now = hitAt(e, s);
        if (now) v = { ...s, x: s.x - (now.x - drag.hit.x), y: s.y + (now.y - drag.hit.y) };
      }
      this.setPose(drag.pose, v, `drag.${drag.pose}`);
    });
    const end = () => {
      drag = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!active()) return;
        const pose = poseHere();
        if (!pose) return;
        e.preventDefault();
        const v = this.poseValues(pose);
        if (e.altKey) this.setPose(pose, { ...v, focalLength: Math.max(18, Math.min(120, v.focalLength * Math.exp(-e.deltaY * 0.001))) }, `lens.${pose}`);
        else this.setPose(pose, { ...v, distance: Math.max(40, Math.min(2400, v.distance * Math.exp(e.deltaY * 0.001))) }, `dolly.${pose}`);
      },
      { passive: false },
    );
  }
}

// ---------------------------------------------------------------- card

export class CardPanel {
  private el: HTMLElement | null = null;
  constructor(
    private ctx: StudioCtx,
    private jobs: JobsClient,
  ) {}

  mount(el: HTMLElement) {
    this.el = el;
    this.render();
  }

  render() {
    const el = this.el;
    if (!el) return;
    const card = this.ctx.film().card;
    if (!card) {
      el.innerHTML = `<div class="note">This film has no end card.</div>`;
      return;
    }
    const q = card.query ?? {};
    const d = card.defaults ?? {};
    const drafts = card.drafts ?? [];
    el.innerHTML = `
      <div class="label">End card</div>
      <label class="field"><span>Slogan</span><input class="cd-line" type="text" value="${esc(q.line ?? '')}" placeholder="${esc(d.line ?? '')}"></label>
      ${drafts.length ? `<div class="cd-drafts">${drafts.map((x) => `<button class="chip${x === q.line ? ' on' : ''}" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
      <label class="field"><span>Web address</span><input class="cd-url" type="text" value="${esc(q.url ?? '')}" placeholder="(none)"></label>
      <label class="check"><input class="cd-nourl" type="checkbox"${q.url ? '' : ' checked'}> no web address on the card</label>
      <button class="btn cd-render">${HOSTED ? 'Save the card' : 'Save and render the card'}</button>
      <div class="note cd-note">${
        HOSTED
          ? 'The card in the picture follows these words as you type (seek to the HASHMRK marker at the end). The finals render it from the same layout.'
          : `The card's picture is rendered from <span class="mono">${esc(card.html)}</span> with these words. The film shows it at the end (seek to the HASHMRK marker).`
      } Spanish, as the app speaks: accents (á, í, ñ) are fine.</div>`;
    const line = el.querySelector('.cd-line') as HTMLInputElement;
    const url = el.querySelector('.cd-url') as HTMLInputElement;
    const nourl = el.querySelector('.cd-nourl') as HTMLInputElement;
    const set = (patch: { line?: string; url?: string }, key: string) =>
      this.ctx.store.change((dd) => {
        dd.card = { ...(dd.card ?? {}), ...patch };
        if (dd.card.line === d.line) delete dd.card.line;
        if (dd.card.url === d.url) delete dd.card.url;
      }, key);
    line.oninput = () => {
      set({ line: line.value }, 'card.line');
      for (const c of el.querySelectorAll<HTMLElement>('.cd-drafts .chip')) c.classList.toggle('on', c.dataset.v === line.value);
    };
    url.oninput = () => {
      nourl.checked = !url.value;
      set({ url: url.value }, 'card.url');
    };
    nourl.onchange = () => {
      url.value = nourl.checked ? '' : (d.url ?? '');
      set({ url: url.value }, 'card.url');
    };
    for (const b of el.querySelectorAll<HTMLButtonElement>('.cd-drafts .chip')) b.onclick = () => (set({ line: b.dataset.v! }, 'card.draft'), this.render());
    (el.querySelector('.cd-render') as HTMLButtonElement).onclick = async () => {
      const note = el.querySelector('.cd-note') as HTMLElement;
      try {
        if (this.ctx.store.dirty) await this.ctx.store.save();
        if (HOSTED) {
          note.textContent = 'Saved.';
          return;
        }
        note.textContent = 'Rendering the card…';
        const job = await this.jobs.runToEnd('card', this.ctx.film().id, '16:9');
        note.textContent = job.status === 'done' ? 'Card rendered: seek to the end to see it.' : `The card did not render (${job.status}). See the Render tab's log.`;
        this.ctx.reloadCards();
      } catch (err) {
        note.textContent = String((err as Error).message ?? err);
      }
    };
  }
}

// ---------------------------------------------------------------- render jobs

export interface JobView {
  id: number;
  kind: string;
  film: string;
  format: string;
  label: string;
  status: 'running' | 'done' | 'failed' | 'stopped';
  started: number;
  ended?: number;
  step: string;
  progress?: { done: number; total: number };
  log: string[];
}

export class JobsClient {
  async list(): Promise<{ kinds: { kind: string; label: string; note: string }[]; jobs: JobView[] }> {
    return (await fetch('/__studio/jobs', { cache: 'no-store' })).json();
  }
  async start(kind: string, film: string, format: string): Promise<JobView> {
    const r = await fetch('/__studio/jobs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, film, format }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? `could not start (${r.status})`);
    return j;
  }
  async get(id: number): Promise<JobView> {
    return (await fetch(`/__studio/jobs/${id}`, { cache: 'no-store' })).json();
  }
  async stop(id: number) {
    await fetch(`/__studio/jobs/${id}/stop`, { method: 'POST' });
  }
  async runToEnd(kind: string, film: string, format: string): Promise<JobView> {
    let j = await this.start(kind, film, format);
    while (j.status === 'running') {
      await new Promise((r) => setTimeout(r, 700));
      j = await this.get(j.id);
    }
    return j;
  }
  async files(film: string): Promise<{ name: string; url: string; bytes: number; modified: number }[]> {
    return (await fetch(`/__studio/files?film=${encodeURIComponent(film)}`, { cache: 'no-store' })).json();
  }
}

export class RenderPanel {
  private el: HTMLElement | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private watching: number | null = null;
  private playing: string | null = null;

  constructor(
    private ctx: StudioCtx,
    private jobs: JobsClient,
  ) {}

  mount(el: HTMLElement) {
    this.el = el;
    el.innerHTML = `
      <div class="label rd-title"></div>
      <div class="note" style="margin-top:0">Renders use what is saved (edits.json). Set the format at the top to render 16:9 or 9:16. On a machine with a GPU, start the studio with <span class="mono">STUDIO_GPU=1</span> for fast finals.</div>
      <div class="rd-kinds"></div>
      <div class="rd-job"></div>
      <h3>Delivered</h3>
      <div class="rd-video"></div>
      <div class="rd-files"></div>`;
    void this.refresh();
    this.timer = setInterval(() => {
      if (!el.hidden || this.watching !== null) void this.refresh();
    }, 1000);
  }

  private show(url: string | null) {
    this.playing = url;
    const box = this.el?.querySelector('.rd-video') as HTMLElement | null;
    if (box) box.innerHTML = url ? `<video src="${esc(url)}" controls autoplay playsinline></video>` : '';
  }

  async refresh() {
    const el = this.el;
    if (!el) return;
    const film = this.ctx.film();
    const fmt = this.ctx.format();
    let data: Awaited<ReturnType<JobsClient['list']>>;
    let files: Awaited<ReturnType<JobsClient['files']>>;
    try {
      [data, files] = await Promise.all([this.jobs.list(), this.jobs.files(film.id)]);
    } catch {
      (el.querySelector('.rd-job') as HTMLElement).innerHTML = `<div class="note">The studio's server is not answering (is <span class="mono">npm run studio</span> running?).</div>`;
      return;
    }
    const running = data.jobs.find((j) => j.status === 'running');
    const latest = running ?? data.jobs[0];
    this.watching = running?.id ?? null;
    const full = latest ? await this.jobs.get(latest.id) : null;
    const dirty = this.ctx.store.dirty;
    (el.querySelector('.rd-title') as HTMLElement).textContent = `Render · ${film.id} · ${fmt}`;
    const kindsKey = JSON.stringify([fmt, dirty, !!running]);
    const kindsEl = el.querySelector('.rd-kinds') as HTMLElement;
    if (kindsEl.dataset.key !== kindsKey) {
      kindsEl.dataset.key = kindsKey;
      kindsEl.innerHTML = data.kinds
        .map(
          (k) =>
            `<button class="btn rd-start" data-kind="${k.kind}"${running ? ' disabled' : ''}><b>${esc(k.label)}</b> · ${k.kind === 'card' || k.kind === 'score' ? 'all formats' : fmt}${dirty ? ' · saves first' : ''}<br><span class="dim">${esc(k.note)}</span></button>`,
        )
        .join('');
      for (const b of kindsEl.querySelectorAll<HTMLButtonElement>('.rd-start'))
        b.onclick = async () => {
          try {
            if (this.ctx.store.dirty) await this.ctx.store.save();
            const kind = b.dataset.kind!;
            await this.jobs.start(kind, film.id, kind === 'card' || kind === 'score' ? '16:9' : this.ctx.format());
            this.ctx.status(`started: ${kind}`);
            void this.refresh();
          } catch (err) {
            this.ctx.status(String((err as Error).message ?? err));
          }
        };
    }
    const prog = full?.progress ? Math.round((full.progress.done / full.progress.total) * 100) : null;
    (el.querySelector('.rd-job') as HTMLElement).innerHTML = full
      ? `<h3>${esc(full.label)} · ${esc(full.format)} <span class="dim">${full.status === 'running' ? `· ${esc(full.step)}` : `· ${full.status}`}</span></h3>
         ${prog !== null && full.status === 'running' ? `<div class="rd-bar"><i style="width:${prog}%"></i></div><div class="dim mono">${full.progress!.done} / ${full.progress!.total} frames</div>` : ''}
         <pre class="rd-log">${esc(full.log.slice(-14).join('\n'))}</pre>
         ${full.status === 'running' ? '<button class="btn rd-stop">Stop</button>' : ''}`
      : '';
    const filesKey = JSON.stringify(files.map((f) => [f.name, f.modified]));
    const filesEl = el.querySelector('.rd-files') as HTMLElement;
    if (filesEl.dataset.key !== filesKey) {
      filesEl.dataset.key = filesKey;
      filesEl.innerHTML = files.length
        ? files
            .map(
              (f) =>
                `<div class="rd-file"><button class="linkish rd-play" data-url="${esc(f.url)}">${esc(f.name)}</button><span class="dim mono">${(f.bytes / 1024 / 1024).toFixed(1)} MB · ${new Date(f.modified).toLocaleString()}</span><a href="${esc(f.url)}" download title="Download">↓</a></div>`,
            )
            .join('')
        : '<div class="note">Nothing delivered yet.</div>';
      for (const b of filesEl.querySelectorAll<HTMLButtonElement>('.rd-play')) b.onclick = () => this.show(this.playing === `${b.dataset.url}?v=${Date.now()}` ? null : `${b.dataset.url}?v=${Date.now()}`);
    }
    const stop = el.querySelector('.rd-stop') as HTMLElement | null;
    if (stop && full) stop.onclick = () => void this.jobs.stop(full.id).then(() => this.refresh());
  }
}

// ---------------------------------------------------------------- render (hosted)

/** Copies of the film delivered with the hosted studio (written into the build by `npm run studio:hosted`). */
interface Delivery {
  name: string;
  url: string;
  bytes: number;
  note?: string;
}

/**
 * The Render tab of the hosted studio: no renderer behind the page, so it says
 * how renders happen (Claude renders what you saved), gives the edits as JSON
 * to copy or download, and plays the copies delivered with the page.
 */
export class HostedRenderPanel {
  private el: HTMLElement | null = null;
  constructor(
    private ctx: StudioCtx,
    private deliveries: Delivery[],
    private where: () => string,
  ) {}

  mount(el: HTMLElement) {
    this.el = el;
    this.render();
  }

  render() {
    const el = this.el;
    if (!el) return;
    const film = this.ctx.film();
    const mine = this.deliveries.filter((d) => d.url.includes(film.id.replace('/', '-')));
    el.innerHTML = `
      <div class="label">Render · ${esc(film.id)}</div>
      <p class="rd-lead">This studio runs in your browser. <b>Save</b> keeps your changes in ${esc(this.where())}; renders happen on a computer with the studio's tools.</p>
      <ol class="rd-steps">
        <li>Make your changes and <b>Save</b>.</li>
        <li>Tell Claude: <span class="mono">render my studio edits</span>.</li>
        <li>Claude copies them into the film (<span class="mono">edits.json</span>), renders the review copies and the finals, and they appear here.</li>
      </ol>
      <button class="btn rd-copy">Copy my saved changes (JSON)</button>
      <button class="btn rd-dl">Download edits.json</button>
      <div class="note rd-msg"></div>
      <h3>Delivered</h3>
      <div class="rd-video"></div>
      <div class="rd-files">${
        mine.length
          ? mine
              .map(
                (f) =>
                  `<div class="rd-file"><button class="linkish rd-play" data-url="${esc(f.url)}">${esc(f.name)}</button><span class="dim mono">${(f.bytes / 1024 / 1024).toFixed(1)} MB</span><span></span></div>${f.note ? `<div class="dim rd-fnote">${esc(f.note)}</div>` : ''}`,
              )
              .join('')
          : '<div class="note">Nothing delivered with this page yet.</div>'
      }</div>`;
    const msg = el.querySelector('.rd-msg') as HTMLElement;
    const json = () => `${JSON.stringify(prune(this.ctx.store.saved), null, 2)}\n`;
    (el.querySelector('.rd-copy') as HTMLElement).onclick = async () => {
      try {
        await navigator.clipboard.writeText(json());
        msg.textContent = this.ctx.store.dirty ? 'Copied what is saved (you have unsaved changes: Save first to include them).' : 'Copied.';
      } catch {
        msg.textContent = 'The browser refused the copy.';
      }
    };
    (el.querySelector('.rd-dl') as HTMLElement).onclick = async () => {
      try {
        const claude = (window as unknown as { claude?: { use(n: string): Promise<unknown> } }).claude;
        const dl = (await claude?.use('downloads')) as { save(o: { filename: string; data: string }): Promise<unknown> } | null;
        if (!dl) throw new Error('Downloads are not available here: use Copy instead.');
        await dl.save({ filename: 'edits.json', data: json() });
        msg.textContent = 'Downloaded edits.json.';
      } catch (err) {
        msg.textContent = String((err as Error)?.message ?? err);
      }
    };
    for (const b of el.querySelectorAll<HTMLButtonElement>('.rd-play'))
      b.onclick = () => {
        const box = el.querySelector('.rd-video') as HTMLElement;
        box.innerHTML = `<video src="${esc(b.dataset.url!)}" controls autoplay playsinline></video>`;
      };
  }
}
