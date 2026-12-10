/**
 * Plant sound layer: ambient tone, conveyor rumble, machine hums for the focused machine and
 * the three nearest the camera, process sounds and alarms. Driven entirely by simulator state
 * (run_state, throughput, vibration) and alert levels, never by animation timers.
 */
import type { AlertLevel } from '../ml/alerts';
import { MACHINES } from '../sim/config';
import { MACHINE_IDS, type MachineId, type RunState } from '../sim/types';
import { MACHINES_LAYOUT } from '../three/plantLayout';
import type { MachineVisuals } from '../three/types';
import { audio, fadeIn, type Buses } from './engine';
import {
  alarmPeriod, audibleMachines, clampGain, distanceGain, distanceTo, enteredCritical, humLevel, humPitch,
  justStopped, panFor, processInterval, roughness, topLevel, type Listener,
} from './mix';
import { alarm, proc } from './sfx';
import { useSound } from './settings';

export interface PlantInput {
  machines: MachineVisuals;
  levels: Partial<Record<MachineId, AlertLevel>> | null;
  focused: MachineId | null;
  listener: Listener;
  paused: boolean;
  /** performance.now() */
  now: number;
}

const POS = Object.fromEntries(MACHINE_IDS.map((id) => [id, MACHINES_LAYOUT[id].pos])) as Record<MachineId, [number, number]>;
const HUM_GAIN = 0.13;
/**
 * Hum partials (multiple of the base pitch, gain). Base pitches are 60 to 110 Hz, below what laptop
 * and phone speakers reproduce, so the 2nd to 4th harmonics carry the hum there (the ear still hears
 * the base pitch); the half-pitch sub adds body on headphones.
 */
const PARTIALS: readonly [OscillatorType, number, number][] = [['triangle', 1, 0.55], ['sine', 2, 0.4], ['sine', 3, 0.26], ['sine', 4, 0.14], ['sine', 0.5, 0.25]];
const XFADE = 0.6;

class Hum {
  private oscs: OscillatorNode[];
  private noise: AudioBufferSourceNode;
  private lfo: OscillatorNode;
  private roughGain: GainNode;
  private lfoDepth: GainNode;
  private out: GainNode;
  private pan: StereoPannerNode;
  constructor(private b: Buses, readonly id: MachineId) {
    const { ctx } = b;
    this.pan = ctx.createStereoPanner();
    this.pan.connect(b.plant);
    this.out = fadeIn(this.pan, 0, 0.01);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    lp.Q.value = 0.4;
    // Amplitude wobble that deepens with vibration: the "rough" hum.
    const am = ctx.createGain();
    am.gain.value = 1;
    this.lfo = ctx.createOscillator();
    this.lfo.frequency.value = 19 + (id.charCodeAt(1) % 5) * 2;
    this.lfoDepth = ctx.createGain();
    this.lfoDepth.gain.value = 0;
    this.lfo.connect(this.lfoDepth).connect(am.gain);
    am.connect(lp).connect(this.out);
    const f = humPitch(MACHINES[id].type, 0);
    const partial = (type: OscillatorType, mult: number, g: number) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      const gg = ctx.createGain();
      gg.gain.value = g;
      o.connect(gg).connect(am);
      return o;
    };
    this.oscs = PARTIALS.map(([type, mult, g]) => partial(type, mult, g));
    this.noise = ctx.createBufferSource();
    this.noise.buffer = b.noise;
    this.noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * 4;
    bp.Q.value = 1.2;
    this.roughGain = ctx.createGain();
    this.roughGain.gain.value = 0;
    this.noise.connect(bp).connect(this.roughGain).connect(lp);
    const t = ctx.currentTime;
    for (const o of this.oscs) o.start(t);
    this.lfo.start(t);
    this.noise.start(t, Math.random() * 1.5);
  }
  set(freq: number, gain: number, rough: number, pan: number) {
    const t = this.b.ctx.currentTime;
    // ~1 s wind-down when a machine stops, matching the scene.
    this.oscs.forEach((o, i) => o.frequency.setTargetAtTime(freq * PARTIALS[i]![1], t, 0.35));
    this.out.gain.setTargetAtTime(clampGain(gain), t, 0.3);
    this.roughGain.gain.setTargetAtTime(rough * 0.6, t, 0.3);
    this.lfoDepth.gain.setTargetAtTime(rough * 0.5, t, 0.3);
    this.pan.pan.setTargetAtTime(pan, t, 0.15);
  }
  fadeOut() {
    const t = this.b.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(0, t, XFADE / 3);
    const end = t + XFADE * 2;
    for (const o of this.oscs) o.stop(end);
    this.lfo.stop(end);
    this.noise.stop(end);
  }
}

function loop(b: Buses, lowpass: number, gain: number): { gain: GainNode; src: AudioBufferSourceNode } {
  const src = b.ctx.createBufferSource();
  src.buffer = b.noise;
  src.loop = true;
  const lp = b.ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = lowpass;
  const g = fadeIn(b.ambient, gain, 1.5);
  src.connect(lp).connect(g);
  src.start(b.ctx.currentTime, Math.random() * 1.5);
  return { gain: g, src };
}

export class PlantAudio {
  private b: Buses | null = null;
  private hums = new Map<MachineId, Hum>();
  private ambient: ReturnType<typeof loop> | null = null;
  private rumble: ReturnType<typeof loop> | null = null;
  private last = { fillerClink: 0, capperClink: 0, puff: 0, chime: -Infinity };
  private prevRun: Partial<Record<MachineId, RunState>> = {};
  private prevTop: AlertLevel = 'normal';

  update(i: PlantInput) {
    const b = audio();
    if (!b) return;
    if (this.b !== b) this.start(b);
    const m = i.machines;
    const want = new Set(audibleMachines(i.focused, POS, i.listener));
    for (const [id, h] of this.hums) if (!want.has(id)) { h.fadeOut(); this.hums.delete(id); }
    for (const id of want) {
      const h = this.hums.get(id) ?? new Hum(b, id);
      this.hums.set(id, h);
      const v = m[id];
      const near = distanceGain(distanceTo(POS[id], i.listener));
      const focusBoost = id === i.focused ? 1.3 : 1;
      h.set(humPitch(MACHINES[id].type, v.throughput), HUM_GAIN * humLevel(v.runState, v.throughput) * near * focusBoost, roughness(v.vibration), panFor(POS[id], i.listener));
    }
    const t = b.ctx.currentTime;
    this.rumble!.gain.gain.setTargetAtTime(clampGain(0.07 * m.M8.throughput), t, 0.35);
    if (!i.paused) this.process(i);
    this.alarms(i);
  }

  private process(i: PlantInput) {
    const { machines: m, listener: l, now } = i;
    const at = (id: MachineId) => ({ g: distanceGain(distanceTo(POS[id], l)), p: panFor(POS[id], l) });
    const due = (key: 'fillerClink' | 'capperClink' | 'puff', iv: number | null) => {
      if (iv === null || now - this.last[key] < iv * (0.8 + Math.random() * 0.4)) return false;
      this.last[key] = now;
      return true;
    };
    const f = m.M4.throughput, c = m.M5.throughput;
    if (due('fillerClink', processInterval(f, 420))) { const a = at('M4'); proc.clink(0.05 * f * a.g, a.p); }
    if (due('capperClink', processInterval(c, 560))) { const a = at('M5'); proc.clink(0.045 * c * a.g, a.p); }
    if (due('puff', processInterval(c, 1500))) { const a = at('M5'); proc.puff(0.05 * c * a.g, a.p); }
  }

  private alarms(i: PlantInput) {
    for (const id of MACHINE_IDS) {
      const run = i.machines[id].runState;
      if (justStopped(this.prevRun[id], run)) alarm.relay(panFor(POS[id], i.listener));
      this.prevRun[id] = run;
    }
    const top = topLevel(i.levels ? Object.values(i.levels) : []);
    if (enteredCritical(this.prevTop, top) && useSound.getState().alarmsOn && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try { navigator.vibrate(180); } catch { /* not allowed */ }
    }
    const period = alarmPeriod(top);
    if (period !== null && (alarmPeriod(this.prevTop) ?? Infinity) > period) this.last.chime = -Infinity; // escalation: chime now
    if (period !== null && i.now - this.last.chime >= period * 1000) {
      this.last.chime = i.now;
      alarm.chime();
    }
    this.prevTop = top;
  }

  private start(b: Buses) {
    this.stop();
    this.b = b;
    this.ambient = loop(b, 600, 0.03);
    this.rumble = loop(b, 200, 0);
  }

  stop() {
    for (const h of this.hums.values()) h.fadeOut();
    this.hums.clear();
    for (const l of [this.ambient, this.rumble]) {
      if (!l || !this.b) continue;
      const t = this.b.ctx.currentTime;
      l.gain.gain.cancelScheduledValues(t);
      l.gain.gain.setTargetAtTime(0, t, 0.2);
      l.src.stop(t + 1);
    }
    this.ambient = this.rumble = null;
    this.b = null;
  }
}
