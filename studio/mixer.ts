/**
 * The studio's mixer: mute, solo, fader and take per track, the reverb
 * return, live while the film plays.
 *
 * Live: every track's dry stem and its own reverb return (rendered offline
 * by the score engine at the film's own faders) play through gain nodes and
 * a live copy of the master chain, so a fader, a mute or a solo is heard at
 * once. A take is audition-by-render: the track's stems are re-rendered
 * offline with the other take (a second or two). Behind it the full mix is
 * re-rendered offline with the mixer's settings, so the Score lane, the
 * meters and "Download WAV" are the real thing, not a live approximation.
 *
 * A/B flips between the film's own mix and the mixer's, at the playhead.
 * "Copy mix as JSON" gives the faders, mutes and takes to paste back into
 * the film's score.
 */
import type { Film } from '../core/film';
import { EQ_HIGH_HZ, EQ_LOW_HZ, type MixOverrides, type TrackSpec } from '../core/score';
import { encodeWav, renderScoreBuffers } from '../engine/audio/score-engine';

const dbToGain = (db: number) => Math.pow(10, db / 20);

export interface MixerHost {
  film: Film;
  audio: Record<string, AudioBuffer>;
  /** The playhead, s. */
  now(): number;
  playing(): boolean;
  /** Restart playback at the playhead (after a stem changed). */
  restart(): void;
  /** Lanes and meters must redraw. */
  changed(): void;
  /** The mix as saved in the film's edits.json (the mixer starts from it). */
  initial?: MixOverrides;
  /** The mixer's state changed: it belongs in the film's edits (`mix`). */
  mixChanged?(state: MixOverrides): void;
}

export class Mixer {
  private state: MixOverrides;
  private solo = new Set<string>();
  /** A/B: true plays the film's own mix (the mixer's state is kept, not applied). */
  private filmMix = false;
  private nodes = new Map<string, { dry: GainNode; wet: GainNode; eq: BiquadFilterNode[] }>();
  private analyser: AnalyserNode | null = null;
  private spectrum: Float32Array | null = null;
  private sources: AudioBufferSourceNode[] = [];
  private reverbBus: GainNode | null = null;
  private status = '';
  private rerender: ReturnType<typeof setTimeout> | null = null;
  private generation = 0;
  private el: HTMLElement | null = null;

  constructor(private host: MixerHost) {
    this.state = structuredClone(host.initial ?? {});
  }

  /** The mixer's state (what Save writes to edits.json as `mix`). */
  get mix(): MixOverrides {
    return this.state;
  }

  /** Replace the state (undo, revert to saved) and refresh what depends on it. */
  async load(state: MixOverrides) {
    const before = Object.keys(this.state.takes ?? {});
    this.state = structuredClone(state ?? {});
    const after = Object.keys(this.state.takes ?? {});
    if (this.el) this.mount(this.el);
    const retake = [...new Set([...before, ...after])];
    if (retake.length) await this.renderStems(retake);
    this.applyLive();
    this.scheduleMix();
  }
  private get tracks(): TrackSpec[] {
    return this.host.film.score?.tracks ?? [];
  }
  private get spec() {
    return this.host.film.score!;
  }

  /** The overrides in force (none while A/B is on the film's own mix). */
  get overrides(): MixOverrides {
    return this.filmMix ? {} : this.state;
  }

  /** Is the track heard in the mix as it stands (not muted, not outside a solo)? */
  audible(id: string): boolean {
    const tr = this.tracks.find((x) => x.id === id);
    return !tr || this.trackGain(tr) > 0;
  }

  /** Which tracks are heard right now (mutes and solos): the timeline redraws its lanes when this changes. */
  audibleKey(): string {
    return this.tracks.map((tr) => (this.audible(tr.id) ? '1' : '0')).join('');
  }

  hasChanges(): boolean {
    const s = this.state;
    return !!(Object.keys(s.tracks ?? {}).length || s.reverb !== undefined || Object.keys(s.takes ?? {}).length);
  }

  private trackGain(tr: TrackSpec, o = this.overrides): number {
    const t = o.tracks?.[tr.id] ?? {};
    if (t.mute ?? tr.mute) return 0;
    if (this.solo.size && !this.solo.has(tr.id)) return 0;
    // Stems are rendered at the film's fader: play them relative to it.
    return dbToGain((t.gain ?? tr.gain) - tr.gain);
  }

  /** The track's send against the one its wet stem was rendered with (the code's). */
  private sendRatio(tr: TrackSpec, o = this.overrides): number {
    return tr.send ? (o.sends?.[tr.id] ?? tr.send) / tr.send : 0;
  }

  private eqOf(tr: TrackSpec, o = this.overrides) {
    return { low: o.eq?.[tr.id]?.low ?? tr.eq?.low ?? 0, high: o.eq?.[tr.id]?.high ?? tr.eq?.high ?? 0 };
  }

  private reverbGain(o = this.overrides): number {
    return dbToGain((o.reverb ?? this.spec.reverb.gain) - this.spec.reverb.gain);
  }

  // ---------------------------------------------------------------- playback

  /** Start every stem and return at `t` into `dest` through a live master chain. */
  start(ctx: AudioContext, t: number, previewGain: number) {
    this.stop();
    const out = ctx.createGain();
    out.gain.value = previewGain;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 22;
    hp.Q.value = 0.5;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -20;
    glue.ratio.value = 1.6;
    glue.knee.value = 8;
    glue.attack.value = 0.02;
    glue.release.value = 0.25;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.ratio.value = 20;
    limiter.knee.value = 0;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.06;
    const bus = ctx.createGain();
    bus.connect(hp).connect(glue).connect(limiter).connect(out).connect(ctx.destination);
    // The spectrum of what plays (drawn in the panel while the film plays).
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 4096;
    this.analyser.smoothingTimeConstant = 0.75;
    this.spectrum = new Float32Array(this.analyser.frequencyBinCount);
    out.connect(this.analyser);
    this.reverbBus = ctx.createGain();
    this.reverbBus.gain.value = this.reverbGain();
    this.reverbBus.connect(bus);
    const at = ctx.currentTime + 0.03;
    for (const tr of this.tracks) {
      const dryBuf = this.host.audio[`stem-${tr.id}`];
      const wetBuf = this.host.audio[`wet-${tr.id}`];
      if (!dryBuf) continue;
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      dry.gain.value = this.trackGain(tr);
      wet.gain.value = this.trackGain(tr) * this.sendRatio(tr);
      // Tone, live: the stems are flat (the code's tone is none), so the mixer's shelves apply as they are.
      const e = this.eqOf(tr);
      const chain = (into: AudioNode) => {
        const lo = ctx.createBiquadFilter();
        lo.type = 'lowshelf';
        lo.frequency.value = EQ_LOW_HZ;
        lo.gain.value = e.low;
        const hi = ctx.createBiquadFilter();
        hi.type = 'highshelf';
        hi.frequency.value = EQ_HIGH_HZ;
        hi.gain.value = e.high;
        lo.connect(hi).connect(into);
        return [lo, hi];
      };
      const dryEq = chain(dry);
      const wetEq = chain(wet);
      dry.connect(bus);
      wet.connect(this.reverbBus);
      this.nodes.set(tr.id, { dry, wet, eq: [...dryEq, ...wetEq] });
      for (const [buf, node] of [[dryBuf, dryEq[0]], [wetBuf, wetEq[0]]] as const) {
        if (!buf) continue;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(node);
        src.start(at, t);
        this.sources.push(src);
      }
    }
    return at;
  }

  stop() {
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    }
    this.sources = [];
    this.nodes.clear();
    this.reverbBus = null;
  }

  /** Push the current gains to the live nodes (a short glide, no zipper). */
  private applyLive() {
    for (const tr of this.tracks) {
      const n = this.nodes.get(tr.id);
      if (!n) continue;
      const g = this.trackGain(tr);
      n.dry.gain.setTargetAtTime(g, n.dry.context.currentTime, 0.015);
      n.wet.gain.setTargetAtTime(g * this.sendRatio(tr), n.wet.context.currentTime, 0.015);
      const e = this.eqOf(tr);
      n.eq.forEach((f, i) => f.gain.setTargetAtTime(i % 2 ? e.high : e.low, f.context.currentTime, 0.02));
    }
    this.reverbBus?.gain.setTargetAtTime(this.reverbGain(), this.reverbBus.context.currentTime, 0.015);
  }

  // ---------------------------------------------------------------- state

  private save() {
    this.host.mixChanged?.(this.state);
  }

  private setTrack(id: string, patch: { gain?: number; mute?: boolean }) {
    const tr = this.tracks.find((x) => x.id === id)!;
    const cur = { ...(this.state.tracks?.[id] ?? {}), ...patch };
    if (cur.gain !== undefined && Math.abs(cur.gain - tr.gain) < 0.05) delete cur.gain;
    if (cur.mute !== undefined && cur.mute === !!tr.mute) delete cur.mute;
    const tracks = { ...(this.state.tracks ?? {}) };
    if (Object.keys(cur).length) tracks[id] = cur;
    else delete tracks[id];
    this.state = { ...this.state, tracks };
    this.save();
    this.applyLive();
    this.host.changed();
    this.scheduleMix();
  }

  /** Tone (dB) and reverb send: live on the stems, and in the offline mix a moment later. */
  private setTone(id: string, patch: { low?: number; high?: number; send?: number }) {
    const tr = this.tracks.find((x) => x.id === id)!;
    if (patch.send !== undefined) {
      const sends = { ...(this.state.sends ?? {}) };
      if (Math.abs(patch.send - (tr.send ?? 0)) < 0.005) delete sends[id];
      else sends[id] = Math.round(patch.send * 100) / 100;
      this.state = { ...this.state, sends };
    }
    if (patch.low !== undefined || patch.high !== undefined) {
      const cur = { ...(this.state.eq?.[id] ?? {}), ...patch };
      delete (cur as { send?: number }).send;
      if (!cur.low) delete cur.low;
      if (!cur.high) delete cur.high;
      const eq = { ...(this.state.eq ?? {}) };
      if (Object.keys(cur).length) eq[id] = cur;
      else delete eq[id];
      this.state = { ...this.state, eq };
    }
    this.save();
    this.applyLive();
    this.host.changed();
    this.scheduleMix();
  }

  private async setTake(id: string, take: string) {
    const tr = this.tracks.find((x) => x.id === id)!;
    const takes = { ...(this.state.takes ?? {}) };
    if (take === tr.takes?.[0]) delete takes[id];
    else takes[id] = take;
    this.state = { ...this.state, takes };
    this.save();
    await this.renderStems([id]);
    this.scheduleMix();
  }

  /** Re-render one or more tracks' stems (dry + return) with the takes in force. */
  private async renderStems(ids: string[]) {
    this.setStatus(`rendering ${ids.join(', ')}…`);
    const only = ids.flatMap((id) => [`stem-${id}`, `wet-${id}`]);
    const bufs = await renderScoreBuffers(this.host.film, { only, mix: { takes: this.overrides.takes ?? {} } });
    Object.assign(this.host.audio, bufs);
    this.host.changed();
    if (this.host.playing()) this.host.restart();
  }

  /** Re-render the full offline mix with the mixer's settings, a moment after the last change. */
  private scheduleMix() {
    if (this.rerender) clearTimeout(this.rerender);
    this.setStatus('mix changed · re-rendering soon');
    this.rerender = setTimeout(async () => {
      const gen = ++this.generation;
      this.setStatus('re-rendering the mix…');
      const t0 = performance.now();
      const { mix } = await renderScoreBuffers(this.host.film, { only: ['mix'], mix: this.overrides });
      if (gen !== this.generation) return;
      this.host.audio.mix = mix;
      this.host.changed();
      this.setStatus(`mix rendered in ${Math.round(performance.now() - t0)} ms${this.filmMix ? ' · A: the film' : this.hasChanges() ? ' · B: the mixer' : ''}`);
    }, 600);
  }

  private setStatus(s: string) {
    this.status = s;
    const el = this.el?.querySelector('.mx-status');
    if (el) el.textContent = s;
  }

  // ---------------------------------------------------------------- UI

  /** Build the panel into `el`. */
  mount(el: HTMLElement) {
    this.el = el;
    const tracks = this.tracks;
    if (!tracks.length) {
      el.innerHTML = '<div class="note">This film has no score.</div>';
      return;
    }
    const o = this.state;
    const row = (tr: TrackSpec) => {
      const t = o.tracks?.[tr.id] ?? {};
      const gain = t.gain ?? tr.gain;
      const takes = tr.takes ?? [];
      const take = o.takes?.[tr.id] ?? takes[0];
      return `
        <div class="mx-row" data-id="${tr.id}" title="${tr.note ?? ''}">
          <div class="mx-head">
            <i class="mx-dot" style="background:${tr.color}"></i>
            <span class="mx-name">${tr.label}</span>
            ${takes.length > 1 ? `<select class="mx-take">${takes.map((k) => `<option${k === take ? ' selected' : ''}>${k}</option>`).join('')}</select>` : '<span></span>'}
            <button class="mx-m${(t.mute ?? tr.mute) ? ' on' : ''}" title="Mute">M</button>
            <button class="mx-s${this.solo.has(tr.id) ? ' on' : ''}" title="Solo">S</button>
          </div>
          <div class="mx-fader">
            <input type="range" min="-48" max="6" step="0.5" value="${gain}">
            <span class="mx-db">${gain.toFixed(1)}</span>
            <span class="mx-meter"><i style="background:${tr.color}"></i></span>
          </div>
          <div class="mx-tone">
            <label title="Low shelf at ${EQ_LOW_HZ} Hz (dB)">low <input class="mx-lo" type="range" min="-12" max="12" step="0.5" value="${this.eqOf(tr, o).low}"><b>${this.eqOf(tr, o).low.toFixed(1)}</b></label>
            <label title="High shelf at ${EQ_HIGH_HZ / 1000} kHz (dB): down to make it less bright">high <input class="mx-hi" type="range" min="-12" max="12" step="0.5" value="${this.eqOf(tr, o).high}"><b>${this.eqOf(tr, o).high.toFixed(1)}</b></label>
            ${tr.send ? `<label title="Reverb send">room <input class="mx-send" type="range" min="0" max="1" step="0.01" value="${o.sends?.[tr.id] ?? tr.send}"><b>${(o.sends?.[tr.id] ?? tr.send).toFixed(2)}</b></label>` : '<span></span>'}
          </div>
        </div>`;
    };
    const rv = o.reverb ?? this.spec.reverb.gain;
    el.innerHTML = `
      <div class="mx-bar">
        <button class="mx-ab" title="A: the film's own mix · B: the mixer">${this.filmMix ? 'A · film' : 'B · mixer'}</button>
        <span class="mx-status">${this.status}</span>
      </div>
      ${tracks.map(row).join('')}
      <div class="mx-row" data-id="reverb">
        <div class="mx-head"><i class="mx-dot" style="background:#8b8bd8"></i><span class="mx-name">Reverb</span><span class="dim">${this.spec.reverb.seconds} s return</span></div>
        <div class="mx-fader"><input type="range" min="-36" max="6" step="0.5" value="${rv}"><span class="mx-db">${rv.toFixed(1)}</span><span class="mx-meter"><i style="background:#8b8bd8"></i></span></div>
      </div>
      <div class="mx-row" data-id="mix">
        <div class="mx-head"><i class="mx-dot" style="background:#f2f2f2"></i><span class="mx-name">Mix</span><span class="dim">offline, mastered on export</span></div>
        <div class="mx-fader"><span></span><span class="mx-db"></span><span class="mx-meter"><i style="background:#f2f2f2"></i></span></div>
      </div>
      <div class="mx-spec"><canvas class="mx-spec-c"></canvas><span class="dim mx-spec-l">spectrum · plays while the film plays</span></div>
      <div class="note">Your mix is saved with the film (Save, top right): renders and the score use it. Double-click any slider to reset it. "high" down makes a track less bright; "room" is its reverb.</div>
      <button class="btn mx-copy">Copy mix as JSON</button>
      <button class="btn mx-wav">Download WAV (this mix)</button>
      <button class="btn mx-reset">Reset to the code's mix</button>
      <div class="note">Faders, mutes and solos are live. A take re-renders that track. The Score lane follows a second later.</div>`;

    for (const tr of tracks) {
      const r = el.querySelector(`.mx-row[data-id="${tr.id}"]`) as HTMLElement;
      const input = r.querySelector('input') as HTMLInputElement;
      const db = r.querySelector('.mx-db') as HTMLElement;
      input.oninput = () => {
        db.textContent = Number(input.value).toFixed(1);
        this.setTrack(tr.id, { gain: Number(input.value) });
      };
      input.ondblclick = () => {
        input.value = String(tr.gain);
        input.oninput?.(new Event('input'));
      };
      (r.querySelector('.mx-m') as HTMLElement).onclick = (e) => {
        const on = !(e.target as HTMLElement).classList.contains('on');
        (e.target as HTMLElement).classList.toggle('on', on);
        this.setTrack(tr.id, { mute: on });
      };
      (r.querySelector('.mx-s') as HTMLElement).onclick = (e) => {
        const on = !this.solo.has(tr.id);
        if (on) this.solo.add(tr.id);
        else this.solo.delete(tr.id);
        (e.target as HTMLElement).classList.toggle('on', on);
        this.applyLive();
        this.host.changed();
      };
      const tone = (cls: string, k: 'low' | 'high' | 'send', def: number) => {
        const i = r.querySelector(cls) as HTMLInputElement | null;
        if (!i) return;
        const b = i.nextElementSibling as HTMLElement;
        i.oninput = () => {
          b.textContent = Number(i.value).toFixed(k === 'send' ? 2 : 1);
          this.setTone(tr.id, { [k]: Number(i.value) });
        };
        i.ondblclick = () => {
          i.value = String(def);
          i.oninput?.(new Event('input'));
        };
      };
      tone('.mx-lo', 'low', 0);
      tone('.mx-hi', 'high', 0);
      tone('.mx-send', 'send', tr.send ?? 0);
      const sel = r.querySelector('.mx-take') as HTMLSelectElement | null;
      if (sel) sel.onchange = () => void this.setTake(tr.id, sel.value);
    }
    const rr = el.querySelector('.mx-row[data-id="reverb"]') as HTMLElement;
    const rin = rr.querySelector('input') as HTMLInputElement;
    rin.oninput = () => {
      (rr.querySelector('.mx-db') as HTMLElement).textContent = Number(rin.value).toFixed(1);
      const v = Number(rin.value);
      this.state = { ...this.state, reverb: Math.abs(v - this.spec.reverb.gain) < 0.05 ? undefined : v };
      this.save();
      this.applyLive();
      this.scheduleMix();
    };
    (el.querySelector('.mx-ab') as HTMLElement).onclick = async (e) => {
      this.filmMix = !this.filmMix;
      (e.target as HTMLElement).textContent = this.filmMix ? 'A · film' : 'B · mixer';
      (e.target as HTMLElement).classList.toggle('on', this.filmMix);
      // Takes differ between A and B: re-render the tracks whose take is not the film's.
      const changed = Object.keys(this.state.takes ?? {});
      if (changed.length) await this.renderStems(changed);
      this.applyLive();
      this.scheduleMix();
    };
    (el.querySelector('.mx-copy') as HTMLElement).onclick = () => {
      const tracks = Object.fromEntries(this.tracks.map((tr) => [tr.id, { gain: this.state.tracks?.[tr.id]?.gain ?? tr.gain, ...(this.state.tracks?.[tr.id]?.mute ? { mute: true } : {}) }]));
      const out = { tracks, reverb: this.state.reverb ?? this.spec.reverb.gain, takes: this.state.takes ?? {} };
      void navigator.clipboard.writeText(JSON.stringify(out, null, 2));
      this.setStatus('copied: paste into the film\'s score (gain per track, reverb.gain, takes first)');
    };
    (el.querySelector('.mx-wav') as HTMLElement).onclick = () => {
      const buf = this.host.audio.mix;
      if (!buf) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([encodeWav(buf) as BlobPart], { type: 'audio/wav' }));
      a.download = `${this.host.film.id.replace('/', '-')}-${this.filmMix ? 'film' : 'mixer'}-mix.wav`;
      a.click();
    };
    (el.querySelector('.mx-reset') as HTMLElement).onclick = async () => {
      const takes = Object.keys(this.state.takes ?? {});
      this.state = {};
      this.solo.clear();
      this.save();
      this.mount(el);
      if (takes.length) await this.renderStems(takes);
      this.applyLive();
      this.scheduleMix();
    };
  }

  /** Meters at the playhead: post-fader RMS over 50 ms per track, the return, and the offline mix. */
  meters(rms: (buf: AudioBuffer | undefined, t: number) => number) {
    if (!this.el) return;
    const t = this.host.now();
    const set = (id: string, db: number) => {
      const i = this.el!.querySelector(`.mx-row[data-id="${id}"] .mx-meter i`) as HTMLElement | null;
      if (i) i.style.width = `${Math.max(0, Math.min(100, ((db + 60) / 60) * 100))}%`;
    };
    let rv = -Infinity;
    for (const tr of this.tracks) {
      const g = this.trackGain(tr);
      const off = g > 0 ? 20 * Math.log10(g) : -Infinity;
      set(tr.id, rms(this.host.audio[`stem-${tr.id}`], t) + off);
      rv = Math.max(rv, rms(this.host.audio[`wet-${tr.id}`], t) + off);
    }
    set('reverb', rv + 20 * Math.log10(this.reverbGain() + 1e-9));
    set('mix', rms(this.host.audio.mix, t));
    this.drawSpectrum();
  }

  /** Log-frequency spectrum of what plays (30 Hz – 16 kHz), with its centroid. */
  private drawSpectrum() {
    const cv = this.el?.querySelector('.mx-spec-c') as HTMLCanvasElement | null;
    if (!cv) return;
    const dpr = devicePixelRatio || 1;
    const W = cv.clientWidth;
    const H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr)) cv.width = Math.round(W * dpr);
    if (cv.height !== Math.round(H * dpr)) cv.height = Math.round(H * dpr);
    const g = cv.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const lo = Math.log(30);
    const hi = Math.log(16000);
    const xOf = (f: number) => ((Math.log(f) - lo) / (hi - lo)) * W;
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.font = '9px Mono, monospace';
    for (const f of [100, 250, 1000, 2500, 10000]) {
      g.fillRect(xOf(f), 0, 1, H);
      g.fillText(f >= 1000 ? `${f / 1000}k` : String(f), xOf(f) + 2, H - 2);
    }
    const label = this.el?.querySelector('.mx-spec-l') as HTMLElement | null;
    if (!this.analyser || !this.spectrum || !this.host.playing()) return;
    this.analyser.getFloatFrequencyData(this.spectrum as Float32Array<ArrayBuffer>);
    const sr = this.analyser.context.sampleRate;
    const bin = sr / this.analyser.fftSize;
    g.fillStyle = 'rgba(255,106,43,0.75)';
    let num = 0;
    let den = 0;
    for (let x = 0; x < W; x++) {
      const f0 = Math.exp(lo + (x / W) * (hi - lo));
      const f1 = Math.exp(lo + ((x + 1) / W) * (hi - lo));
      let m = -140;
      for (let k = Math.floor(f0 / bin); k <= Math.ceil(f1 / bin) && k < this.spectrum.length; k++) m = Math.max(m, this.spectrum[k]);
      const y = Math.max(0, Math.min(1, (m + 100) / 80));
      g.fillRect(x, H - 12 - y * (H - 14), 1, y * (H - 14));
    }
    for (let k = 1; k < this.spectrum.length; k++) {
      const p = Math.pow(10, this.spectrum[k] / 10);
      num += p * k * bin;
      den += p;
    }
    const c = den > 0 ? num / den : 0;
    if (c > 0) {
      g.fillStyle = '#f2f2f2';
      g.fillRect(xOf(c), 0, 1.5, H - 12);
    }
    if (label) label.textContent = `spectrum · centroid ${c >= 1000 ? `${(c / 1000).toFixed(2)} kHz` : `${Math.round(c)} Hz`}`;
  }
}
