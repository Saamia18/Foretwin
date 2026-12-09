/**
 * Energy analysis on simulator runs. Pure. Baselines are fitted from a healthy run of the same
 * seed: for each machine, energy against load (E = a + b * load^2, the simulator's power law)
 * with the residual spread, plus the load mean and spread.
 */
import { SIM, TARIFF } from '../sim/config';
import type { FactoryStep } from '../sim/factory';
import { MACHINE_IDS, type MachineId } from '../sim/types';

export interface Baseline {
  a: number;
  b: number;
  /** Residual standard deviation of energy around the fitted curve, kW. */
  sigmaE: number;
  loadMean: number;
  loadStd: number;
}

export const ENERGY_RULE = {
  /** Energy z-score (above the healthy energy-at-load curve) that counts as high. */
  zEnergy: 3,
  /** Idle-running: load z-score at or below this (clearly lower load than healthy running). */
  zLoadLow: -1.5,
  /** Overload: load z-score at or above this. */
  zLoadHigh: 1.5,
  /** Consecutive samples before a flag is raised. */
  persist: 5,
  /** Floors so a near-noiseless fit does not make every wobble significant. */
  sigmaFloorRel: 0.01,
  loadStdFloor: 0.02,
} as const;

/** Fits each machine's healthy baseline from the samples where it was running. */
export function fitBaselines(steps: readonly FactoryStep[]): Record<MachineId, Baseline> {
  const out = {} as Record<MachineId, Baseline>;
  for (const id of MACHINE_IDS) {
    const xs: number[] = [], ys: number[] = [], loads: number[] = [];
    for (const st of steps) {
      const s = st.samples.find((x) => x.machine === id);
      if (!s || !s.running || !Number.isFinite(s.energy)) continue;
      xs.push(s.load * s.load);
      ys.push(s.energy);
      loads.push(s.load);
    }
    const n = xs.length;
    const mx = xs.reduce((p, v) => p + v, 0) / n, my = ys.reduce((p, v) => p + v, 0) / n;
    let sxy = 0, sxx = 0;
    for (let i = 0; i < n; i++) { sxy += (xs[i]! - mx) * (ys[i]! - my); sxx += (xs[i]! - mx) ** 2; }
    const b = sxx > 1e-12 ? sxy / sxx : 0;
    const a = my - b * mx;
    const resid = ys.map((y, i) => y - (a + b * xs[i]!));
    const sigma = Math.sqrt(resid.reduce((p, r) => p + r * r, 0) / Math.max(1, n - 2));
    const lm = loads.reduce((p, v) => p + v, 0) / n;
    const ls = Math.sqrt(loads.reduce((p, v) => p + (v - lm) ** 2, 0) / Math.max(1, n - 1));
    out[id] = { a, b, sigmaE: Math.max(sigma, ENERGY_RULE.sigmaFloorRel * my), loadMean: lm, loadStd: Math.max(ls, ENERGY_RULE.loadStdFloor) };
  }
  return out;
}

export const expectedEnergy = (b: Baseline, load: number) => b.a + b.b * load * load;
export const energyZ = (b: Baseline, load: number, energy: number) => (energy - expectedEnergy(b, load)) / b.sigmaE;
export const loadZ = (b: Baseline, load: number) => (load - b.loadMean) / b.loadStd;

export type FlagKind = 'idle-running' | 'overload';

/** The flag a single sample would get, before persistence. Off machines and missing readings get none. */
export function sampleFlag(b: Baseline, load: number, energy: number, running: boolean, rule = ENERGY_RULE): FlagKind | null {
  if (!running || !Number.isFinite(energy) || energy <= 0) return null;
  if (energyZ(b, load, energy) < rule.zEnergy) return null;
  const zl = loadZ(b, load);
  if (zl <= rule.zLoadLow) return 'idle-running';
  if (zl >= rule.zLoadHigh) return 'overload';
  return null;
}

export interface FlagInterval { machine: MachineId; kind: FlagKind; start: number; end: number; excessKwh: number; cost: number }

/** Tariff rate at sample t (wall-clock hour from SIM.startHour). Illustrative tariff. */
export function tariffAt(t: number): number {
  const hour = (SIM.startHour + Math.floor(t * SIM.sampleMinutes) / 60) % 24;
  return hour >= TARIFF.peakStartHour && hour < TARIFF.peakEndHour ? TARIFF.peak : TARIFF.offPeak;
}

/**
 * Flag intervals per machine: a run of at least `persist` samples with the same flag. Excess energy is
 * what was drawn above the healthy energy-at-load curve during the interval (kWh), priced at the tariff.
 */
export function detectFlags(steps: readonly FactoryStep[], base: Record<MachineId, Baseline>, rule = ENERGY_RULE): FlagInterval[] {
  const out: FlagInterval[] = [];
  for (const id of MACHINE_IDS) {
    let cur: { kind: FlagKind; start: number; kwh: number; cost: number; n: number } | null = null;
    const close = (end: number) => {
      if (cur && cur.n >= rule.persist) out.push({ machine: id, kind: cur.kind, start: cur.start, end, excessKwh: cur.kwh, cost: cur.cost });
      cur = null;
    };
    for (const st of steps) {
      const s = st.samples.find((x) => x.machine === id)!;
      const f = sampleFlag(base[id], s.load, s.energy, s.running, rule);
      if (f && cur && cur.kind !== f) close(s.t - 1);
      if (!f) { close(s.t - 1); continue; }
      cur ??= { kind: f, start: s.t, kwh: 0, cost: 0, n: 0 };
      const kwh = Math.max(0, s.energy - expectedEnergy(base[id], s.load)) / 60;
      cur.kwh += kwh;
      cur.cost += kwh * tariffAt(s.t);
      cur.n++;
    }
    close(steps[steps.length - 1]?.plant.t ?? 0);
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Plant total power per sample, kW (missing readings count as 0). */
export function plantPower(step: FactoryStep): number {
  return step.samples.reduce((p, s) => p + (Number.isFinite(s.energy) ? s.energy : 0), 0);
}

/** Total kWh and cost of a run at the illustrative tariff. */
export function energyCost(steps: readonly FactoryStep[]): { kwh: number; cost: number } {
  let kwh = 0, cost = 0;
  for (const st of steps) { const k = plantPower(st) / 60; kwh += k; cost += k * tariffAt(st.plant.t); }
  return { kwh, cost };
}
