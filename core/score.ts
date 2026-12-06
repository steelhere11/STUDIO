/**
 * A score is a set of named tracks plus a build function that schedules
 * voices on them for a whole film, from the same cues and curves the picture
 * uses. Rendered offline (OfflineAudioContext), so it is deterministic and
 * exactly as long as the film.
 */

export interface TrackSpec {
  id: string;
  label: string;
  /** Timeline / mixer colour. */
  color: string;
  /** Fader, dB. */
  gain: number;
  /** -1 left … 1 right. */
  pan?: number;
  /** Reverb send, linear 0–1. */
  send?: number;
  /** Tone, dB: a low shelf at 250 Hz and a high shelf at 2.5 kHz (0 = flat). */
  eq?: TrackEq;
  mute?: boolean;
  /** One line on what the track is (shown in the mixer). */
  note?: string;
  /**
   * Alternate takes of the track, by name; the first is the one the film
   * uses. The build function asks `kit.take(id)` which to play, so the
   * studio can audition the others (A/B) without touching the film.
   */
  takes?: string[];
}

/** A track's tone: shelves in dB (low at 250 Hz, high at 2.5 kHz). */
export interface TrackEq {
  low?: number;
  high?: number;
}
export const EQ_LOW_HZ = 250;
export const EQ_HIGH_HZ = 2500;

/** A mix change over a score's own settings: the studio mixer's state, or a render's. */
export interface MixOverrides {
  /** Per track: fader (dB) and mute. */
  tracks?: Record<string, { gain?: number; mute?: boolean }>;
  /** Reverb return, dB. */
  reverb?: number;
  /** Per track: which take plays. */
  takes?: Record<string, string>;
  /** Per track: reverb send, linear 0–1. */
  sends?: Record<string, number>;
  /** Per track: tone (low and high shelves, dB). */
  eq?: Record<string, TrackEq>;
  /** The room's shape (length, decay, damping, pre-delay) over the score's own. */
  room?: Partial<Omit<ReverbSpec, 'gain'>>;
}

export interface ReverbSpec {
  /** Impulse length, s. */
  seconds: number;
  /** Exponential decay steepness (higher = shorter tail). */
  decay: number;
  /** Damping: the tail's low-pass at its end, Hz. */
  damp: number;
  /** Pre-delay, s. */
  predelay: number;
  /** Return level, dB. */
  gain: number;
}

export interface MasterSpec {
  /** Integrated loudness target, LUFS (finals are normalised to this). */
  loudness: number;
  /** True-peak ceiling, dBTP. */
  truePeak: number;
}

/** What a score's build function gets. All times are film seconds. */
export interface ScoreKit {
  ctx: BaseAudioContext;
  duration: number;
  /** The input of a track: connect voices here. */
  track(id: string): AudioNode;
  /** A sample from the project (path relative to the repo root), decoded once per render. */
  sample(path: string): Promise<AudioBuffer>;
  /** Seeded random in [0, 1): same score, same noise, every render. */
  random(): number;
  /** Which take of a track plays (the track's first take unless a render or the studio asks for another). */
  take(id: string): string;
  /** Write a curve f(t) into an AudioParam over [t0, t1]. */
  automate(param: AudioParam, f: (t: number) => number, t0: number, t1: number, rate?: number): void;
}

export interface Score {
  tracks: TrackSpec[];
  reverb: ReverbSpec;
  master: MasterSpec;
  build(kit: ScoreKit): void | Promise<void>;
}
