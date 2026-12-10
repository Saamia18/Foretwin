/**
 * Level 5, Energy Detective. One real seeded run with a mixer overload, a conveyor belt overload and a
 * filler stop (which leaves the mixer blocked but still turning). The two most wasteful machines are
 * ranked by the Energy view's own idle-running and overload detectors; each action is a real rerun of
 * the simulator on the same seed. Pure.
 */
import { detectFlags, fitBaselines, type Baseline, type FlagInterval } from '../../energy/analysis';
import { runSteps } from '../../energy/scenarios';
import { summarize, withStartDelays, type RunSummary } from '../../energy/schedule';
import { initFactory, stepFactory, type FactoryStep } from '../../sim/factory';
import { repair } from '../../sim/interventions';
import { faultScenario, healthyScenario } from '../../sim/scenario';
import { MACHINE_IDS, type MachineId, type Scenario } from '../../sim/types';

export const DETECTIVE = {
  seed: 7,
  /** Samples analysed: the run before the overloaded machines fail, so savings are not failures in disguise. */
  window: 285,
  fillerStop: { start: 150, end: 260 },
  delayMinutes: 60,
} as const;

export function detectiveScenario(seed: number = DETECTIVE.seed): Scenario {
  const a = faultScenario(seed, 'overload', 'M1');
  const b = faultScenario(seed, 'belt_overload', 'M8');
  return { ...a, faults: [...a.faults, ...b.faults], stops: [{ machine: 'M4', ...DETECTIVE.fillerStop }] };
}

export interface DetectiveCase {
  seed: number;
  scenario: Scenario;
  steps: FactoryStep[];
  base: Record<MachineId, Baseline>;
  flags: FlagInterval[];
  /** Flagged excess energy per machine, kWh (0 when never flagged). */
  waste: Record<MachineId, number>;
  /** Machines by flagged waste, most first; only flagged machines. */
  ranking: MachineId[];
  summary: RunSummary;
}

export function buildCase(seed: number = DETECTIVE.seed): DetectiveCase {
  const scenario = detectiveScenario(seed);
  const steps = runSteps(seed, scenario, DETECTIVE.window);
  const base = fitBaselines(runSteps(seed, healthyScenario(seed)));
  const flags = detectFlags(steps, base);
  const waste = Object.fromEntries(MACHINE_IDS.map((id) => [id, 0])) as Record<MachineId, number>;
  for (const f of flags) waste[f.machine] += f.excessKwh;
  const ranking = MACHINE_IDS.filter((id) => waste[id] > 0).sort((x, y) => waste[y] - waste[x]);
  return { seed, scenario, steps, base, flags, waste, ranking, summary: summarize(steps) };
}

/** How many of the two most wasteful machines (by the detectors) were picked: 0, 1 or 2. */
export function pickScore(picks: readonly MachineId[], ranking: readonly MachineId[]): number {
  const top = new Set(ranking.slice(0, 2));
  return new Set(picks.filter((p) => top.has(p))).size;
}

export type EnergyAction =
  | { kind: 'repair'; machine: MachineId; t: number }
  | { kind: 'stop-idle'; machine: MachineId; start: number; end: number }
  | { kind: 'delay'; machine: MachineId; minutes: number };

/** The actions on offer, timed from the detector's own flags. */
export function actionsFor(c: DetectiveCase): EnergyAction[] {
  const out: EnergyAction[] = [];
  for (const m of c.ranking) {
    const first = c.flags.find((f) => f.machine === m && f.kind === 'overload');
    if (first) out.push({ kind: 'repair', machine: m, t: first.start });
  }
  for (const f of c.flags) if (f.kind === 'idle-running' && !out.some((a) => a.kind === 'stop-idle' && a.machine === f.machine)) {
    out.push({ kind: 'stop-idle', machine: f.machine, start: f.start, end: f.end + 1 });
  }
  if (c.ranking[0]) out.push({ kind: 'delay', machine: c.ranking[0], minutes: DETECTIVE.delayMinutes });
  return out;
}

export const actionKey = (a: EnergyAction) => `${a.kind}-${a.machine}`;

/** Reruns the case with the action applied (same seed, same window). */
export function rerun(c: DetectiveCase, a: EnergyAction): FactoryStep[] {
  if (a.kind === 'delay') return runSteps(c.seed, withStartDelays(c.scenario, { [a.machine]: a.minutes }), DETECTIVE.window);
  if (a.kind === 'stop-idle') {
    return runSteps(c.seed, { ...c.scenario, stops: [...c.scenario.stops, { machine: a.machine, start: a.start, end: a.end }] }, DETECTIVE.window);
  }
  let st = initFactory(c.seed, c.scenario), sc = c.scenario;
  const out: FactoryStep[] = [];
  for (let i = 0; i < DETECTIVE.window; i++) {
    if (st.t === a.t) ({ state: st, scenario: sc } = repair(st, sc, a.machine, a.t));
    const s = stepFactory(st, sc);
    st = s.state;
    out.push(s);
  }
  return out;
}

export interface ActionResult { action: EnergyAction; after: RunSummary; savedKwh: number; savedCost: number; bottleDelta: number }

export function actionResult(c: DetectiveCase, a: EnergyAction): ActionResult {
  const after = summarize(rerun(c, a));
  return { action: a, after, savedKwh: c.summary.kwh - after.kwh, savedCost: c.summary.cost - after.cost, bottleDelta: after.bottles - c.summary.bottles };
}
