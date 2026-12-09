/**
 * One-shot sounds. Warm and wooden: sines and triangles through low-pass filters, short
 * percussive envelopes, nothing bright or synthetic-sounding. All gains are clamped.
 */
import { audio, type Buses } from './engine';
import { clampGain, RateLimiter } from './mix';

type Bus = 'ui' | 'plant' | 'alarm';

interface Note {
  freq: number;
  /** Seconds from now. */
  at?: number;
  dur: number;
  gain: number;
  type?: OscillatorType;
  /** Pitch glide to this frequency over the first 40 ms (gives the wood-block knock). */
  drop?: number;
  lowpass?: number;
  pan?: number;
}

function voiceOut(b: Buses, bus: Bus, pan = 0): AudioNode {
  if (!pan) return b[bus];
  const p = b.ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(b[bus]);
  return p;
}

function tone(b: Buses, bus: Bus, n: Note) {
  const { ctx } = b;
  const t = ctx.currentTime + (n.at ?? 0);
  const osc = ctx.createOscillator();
  osc.type = n.type ?? 'sine';
  osc.frequency.setValueAtTime(n.freq, t);
  if (n.drop) osc.frequency.exponentialRampToValueAtTime(n.drop, t + 0.04);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = n.lowpass ?? 2400;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(clampGain(n.gain), t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
  osc.connect(lp).connect(g).connect(voiceOut(b, bus, n.pan));
  osc.start(t);
  osc.stop(t + n.dur + 0.05);
}

function noiseBurst(b: Buses, bus: Bus, o: { at?: number; dur: number; gain: number; freq: number; q: number; pan?: number }) {
  const { ctx } = b;
  const t = ctx.currentTime + (o.at ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = b.noise;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = o.freq;
  bp.Q.value = o.q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(clampGain(o.gain), t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(bp).connect(g).connect(voiceOut(b, bus, o.pan));
  src.start(t, Math.random() * 1.5);
  src.stop(t + o.dur + 0.05);
}

const hoverLimit = new RateLimiter(60);
const clickLimit = new RateLimiter(30);

/** UI sounds. Each is silent until audio is unlocked. */
export const ui = {
  /** Soft wood-block click. */
  click() {
    const b = audio();
    if (!b || !clickLimit.allow(performance.now())) return;
    tone(b, 'ui', { freq: 820, drop: 560, dur: 0.07, gain: 0.12, type: 'triangle', lowpass: 1800 });
  },
  /** Quieter hover tick. */
  hover() {
    const b = audio();
    if (!b || !hoverLimit.allow(performance.now())) return;
    tone(b, 'ui', { freq: 1300, drop: 1000, dur: 0.035, gain: 0.03, type: 'triangle', lowpass: 2200 });
  },
  /** Two-note success chime. */
  success() {
    const b = audio();
    if (!b) return;
    tone(b, 'ui', { freq: 659.3, dur: 0.35, gain: 0.08, type: 'triangle', lowpass: 2000 });
    tone(b, 'ui', { freq: 987.8, at: 0.11, dur: 0.5, gain: 0.07, type: 'triangle', lowpass: 2200 });
  },
  /** Low, gentle thud for a wrong answer. */
  wrong() {
    const b = audio();
    if (!b) return;
    tone(b, 'ui', { freq: 150, drop: 105, dur: 0.22, gain: 0.16, type: 'sine', lowpass: 600 });
  },
  /** Short rising arpeggio for a completed level. */
  levelComplete() {
    const b = audio();
    if (!b) return;
    [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone(b, 'ui', { freq: f, at: i * 0.09, dur: 0.45, gain: 0.07, type: 'triangle', lowpass: 2200 }));
  },
};

/** Process sounds from the plant, placed in the stereo field. Rate limiting is the caller's job. */
export const proc = {
  /** Gentle glass clink: two inharmonic sine partials with a fast decay. */
  clink(gain: number, pan: number) {
    const b = audio();
    if (!b) return;
    const f = 2100 + Math.random() * 500;
    tone(b, 'plant', { freq: f, dur: 0.12, gain: gain * 0.6, lowpass: 4500, pan });
    tone(b, 'plant', { freq: f * 2.76, dur: 0.06, gain: gain * 0.25, lowpass: 7000, pan });
  },
  /** Small pneumatic puff. */
  puff(gain: number, pan: number) {
    const b = audio();
    if (b) noiseBurst(b, 'plant', { dur: 0.12, gain, freq: 1400, q: 0.8, pan });
  },
};

/** Alarm sounds, on the alarm bus (muted by the Alarms switch). */
export const alarm = {
  /** Soft two-tone chime, a falling fourth. */
  chime() {
    const b = audio();
    if (!b) return;
    tone(b, 'alarm', { freq: 587.3, dur: 0.32, gain: 0.1, type: 'triangle', lowpass: 1500 });
    tone(b, 'alarm', { freq: 440, at: 0.28, dur: 0.45, gain: 0.1, type: 'triangle', lowpass: 1400 });
  },
  /** Short relay-click burst when a machine trips or stops. */
  relay(pan = 0) {
    const b = audio();
    if (!b) return;
    [0, 0.045, 0.11].forEach((at, i) => noiseBurst(b, 'alarm', { at, dur: 0.025, gain: 0.14 - i * 0.03, freq: 2600, q: 2.5, pan }));
    tone(b, 'alarm', { freq: 180, drop: 120, at: 0.005, dur: 0.06, gain: 0.08, lowpass: 900, pan });
  },
};
