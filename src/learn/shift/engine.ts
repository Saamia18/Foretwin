/**
 * Shift Manager assessment engine: a seeded shift on the same simulator, with two gradual faults
 * and one sudden stop at seeded times. The learner can inspect, slow the line, schedule
 * maintenance or stop a machine. Deterministic: same seed and same actions, same shift.
 * Pure TypeScript (no DOM); the page drives it at SHIFT.samplesPerSecond.
 */
import { faultMode, MACHINES, OUTPUT } from '../../sim/config';
import { initFactory, stepFactory, type FactoryState, type FactoryStep } from '../../sim/factory';
import { faultSpecAt, repair, setLineSpeed } from '../../sim/interventions';
import { MATERIAL_CHAIN } from '../../sim/graph';
import { Rng, deriveSeed } from '../../sim/rng';
import { healthyScenario } from '../../sim/scenario';
import { MACHINE_IDS, type FaultType, type MachineId, type Scenario } from '../../sim/types';
import type { AlertChange } from '../../ml/monitor';
import { Monitor, observationsOf } from '../../ml/monitor';
import type { MlModels } from '../../ml/models';
import { scoreShift, type FaultOutcome, type ShiftScore } from './scoring';

export const SHIFT = {
  /** Shift length in samples (sim-minutes). At 2 samples per second this is three minutes. */
  samples: 360,
  samplesPerSecond: 2,
  /** Warm-up before the shift so the monitor has a full window. */
  warm: 60,
  slowFactor: 0.7,
  /** Scheduled maintenance: starts after a short lead (planning), lasts a fixed slot, then the machine is repaired. */
  maintLead: 6,
  maintLength: 12,
  /** Stop now: immediate, but an unplanned check takes longer. */
  stopLength: 20,
} as const;

export type ActionKind = 'inspect' | 'maintenance' | 'stop' | 'slow' | 'normal-speed';
export interface ShiftAction { t: number; kind: ActionKind; machine?: MachineId }

export interface PlannedFault { machine: MachineId; type: FaultType; mode: 'gradual' | 'sudden'; at: number }

const pick = <T,>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng.next() * xs.length)]!;

/** The seeded fault plan: two gradual faults and one sudden stop on three different machines. */
export function planFaults(seed: number): PlannedFault[] {
  const rng = new Rng(deriveSeed(seed, 'shift-manager'));
  const used = new Set<MachineId>();
  const choose = (mode: 'gradual' | 'sudden', at: number): PlannedFault => {
    const options = MACHINE_IDS.filter((id) => !used.has(id) && MACHINES[id].faults.some((f) => faultMode(f) === mode));
    const machine = pick(rng, options);
    used.add(machine);
    const type = pick(rng, MACHINES[machine].faults.filter((f) => faultMode(f) === mode));
    return { machine, type, mode, at };
  };
  const w = SHIFT.warm;
  return [
    choose('gradual', w + rng.int(5, 30)),
    choose('gradual', w + rng.int(90, 140)),
    choose('sudden', w + rng.int(200, 290)),
  ];
}

const GRADUAL_START_SEVERITY = 0.12;

function shiftScenario(seed: number, plan: readonly PlannedFault[]): Scenario {
  const length = SHIFT.warm + SHIFT.samples;
  const sc = healthyScenario(seed, length);
  return { ...sc, faults: plan.map((p) => faultSpecAt(p.type, p.machine, p.at, GRADUAL_START_SEVERITY)) };
}

const LAST_MACHINE = MATERIAL_CHAIN[MATERIAL_CHAIN.length - 1]!;
const kwh = (step: FactoryStep) => step.samples.reduce((a, s) => a + (Number.isFinite(s.energy) ? s.energy : 0), 0) / 60;
const bottlesIn = (step: FactoryStep) => (step.samples.find((s) => s.machine === LAST_MACHINE)?.throughput ?? 0) * OUTPUT.ratedBottlesPerMinute;

/** The same seeded shift with no faults and no actions: the reference for output and energy. */
export function referenceTotals(seed: number): { bottles: number; energyKwh: number } {
  const sc = healthyScenario(seed, SHIFT.warm + SHIFT.samples);
  let st = initFactory(seed, sc);
  let bottles = 0, energyKwh = 0;
  for (let t = 0; t < SHIFT.warm + SHIFT.samples; t++) {
    const step = stepFactory(st, sc);
    st = step.state;
    if (t >= SHIFT.warm) { bottles += bottlesIn(step); energyKwh += kwh(step); }
  }
  return { bottles, energyKwh };
}

export interface ReviewRow {
  machine: MachineId;
  type: FaultType;
  mode: 'gradual' | 'sudden';
  /** When the fault was planted (gradual faults start partly developed). */
  at: number;
  firstWatch: number | null;
  firstWarning: number | null;
  firstCritical: number | null;
  failedAt: number | null;
  actedAt: number | null;
  repairedAt: number | null;
}

export interface ShiftResult {
  seed: number;
  score: ShiftScore;
  bottles: number;
  energyKwh: number;
  refBottles: number;
  refEnergyKwh: number;
  unnecessaryStops: number;
  review: ReviewRow[];
  /** Model alerts at Warning or above on machines that had no planted fault. */
  otherAlerts: AlertChange[];
  actions: ShiftAction[];
  modelsUsed: boolean;
}

export class ShiftRunner {
  readonly plan: PlannedFault[];
  scenario: Scenario;
  state: FactoryState;
  last: FactoryStep;
  bottles = 0;
  energyKwh = 0;
  slow = false;
  readonly actions: ShiftAction[] = [];
  readonly alerts: AlertChange[] = [];
  private readonly monitor: Monitor | null;
  private repairsDue: { machine: MachineId; at: number }[] = [];
  private failedAt: Partial<Record<MachineId, number>> = {};
  private repairedAt: Partial<Record<MachineId, number>> = {};
  private lastRepair: Partial<Record<MachineId, number>> = {};
  private unnecessary = 0;

  constructor(readonly seed: number, models: MlModels | null) {
    this.plan = planFaults(seed);
    this.scenario = shiftScenario(seed, this.plan);
    this.state = initFactory(seed, this.scenario);
    this.monitor = models ? new Monitor(models) : null;
    let last: FactoryStep | null = null;
    for (let t = 0; t < SHIFT.warm; t++) last = this.advance();
    this.last = last!;
  }

  /** Current sample, counted from the start of the shift. */
  get elapsed(): number { return this.state.t - SHIFT.warm; }
  get done(): boolean { return this.elapsed >= SHIFT.samples; }
  get modelsReady(): boolean { return this.monitor !== null; }

  ml(id: MachineId) { return this.monitor?.get(id) ?? null; }

  /** Pending maintenance or stop on a machine (sample when it ends), or null. */
  busyUntil(id: MachineId): number | null {
    return this.repairsDue.find((r) => r.machine === id)?.at ?? null;
  }

  /** Sample of the most recent completed maintenance or stop on this machine, or null. */
  servicedAt(id: MachineId): number | null {
    return this.lastRepair[id] ?? null;
  }

  step(): FactoryStep | null {
    if (this.done) return null;
    this.last = this.advance();
    return this.last;
  }

  private advance(): FactoryStep {
    const t = this.state.t;
    for (const r of this.repairsDue.filter((x) => x.at <= t)) {
      const out = repair(this.state, this.scenario, r.machine, t);
      this.state = out.state;
      this.scenario = out.scenario;
      this.repairedAt[r.machine] ??= t;
      this.lastRepair[r.machine] = t;
    }
    this.repairsDue = this.repairsDue.filter((x) => x.at > t);
    const step = stepFactory(this.state, this.scenario);
    this.state = step.state;
    for (const s of step.samples) if (s.runState === 'failed' && this.failedAt[s.machine] === undefined) this.failedAt[s.machine] = t;
    if (this.monitor) this.alerts.push(...this.monitor.observe(t, observationsOf(step.samples)));
    if (t >= SHIFT.warm) { this.bottles += bottlesIn(step); this.energyKwh += kwh(step); }
    return step;
  }

  /** True if the machine has a fault in progress or has failed (so taking it out is justified). */
  private hasProblem(id: MachineId): boolean {
    const t = this.state.t;
    return this.state.machines[id].failed || this.scenario.faults.some((f) => f.machine === id && f.kind === 'progressive' && f.onset <= t);
  }

  inspect(id: MachineId) {
    this.actions.push({ t: this.state.t, kind: 'inspect', machine: id });
  }

  setSlow(on: boolean) {
    if (on === this.slow) return;
    this.slow = on;
    this.scenario = setLineSpeed(this.scenario, this.state.t, on ? SHIFT.slowFactor : 1);
    this.actions.push({ t: this.state.t, kind: on ? 'slow' : 'normal-speed' });
  }

  private takeOut(id: MachineId, kind: 'maintenance' | 'stop', start: number, length: number): boolean {
    if (this.done || this.busyUntil(id) !== null) return false;
    if (!this.hasProblem(id)) this.unnecessary++;
    const end = start + length;
    this.scenario = { ...this.scenario, stops: [...this.scenario.stops, { machine: id, start, end }] };
    this.repairsDue.push({ machine: id, at: end });
    this.actions.push({ t: this.state.t, kind, machine: id });
    return true;
  }

  scheduleMaintenance(id: MachineId): boolean {
    return this.takeOut(id, 'maintenance', this.state.t + SHIFT.maintLead, SHIFT.maintLength);
  }

  stopNow(id: MachineId): boolean {
    return this.takeOut(id, 'stop', this.state.t, SHIFT.stopLength);
  }

  result(): ShiftResult {
    const ref = referenceTotals(this.seed);
    const firstAlert = (id: MachineId, level: AlertChange['to'], from: number) =>
      this.alerts.find((a) => a.machine === id && a.to === level && a.t >= from)?.t ?? null;
    const firstAction = (id: MachineId, from: number) =>
      this.actions.find((a) => a.machine === id && (a.kind === 'maintenance' || a.kind === 'stop') && a.t >= from)?.t ?? null;
    const review: ReviewRow[] = this.plan.map((p) => {
      const from = p.mode === 'gradual' ? SHIFT.warm : p.at;
      return {
        machine: p.machine, type: p.type, mode: p.mode, at: p.at,
        firstWatch: firstAlert(p.machine, 'watch', from),
        firstWarning: firstAlert(p.machine, 'warning', from),
        firstCritical: firstAlert(p.machine, 'critical', from),
        failedAt: this.failedAt[p.machine] ?? null,
        actedAt: firstAction(p.machine, from),
        repairedAt: this.repairedAt[p.machine] ?? null,
      };
    });
    const faults: FaultOutcome[] = review.map((r) => {
      const seen = [r.firstWarning, r.firstCritical, r.failedAt].filter((x): x is number => x !== null);
      return { visibleAt: seen.length ? Math.min(...seen) : null, actedAt: r.actedAt };
    });
    const planted = new Set(this.plan.map((p) => p.machine));
    const score = scoreShift({ bottles: this.bottles, energyKwh: this.energyKwh, refBottles: ref.bottles, refEnergyKwh: ref.energyKwh, faults, unnecessaryStops: this.unnecessary });
    return {
      seed: this.seed, score, bottles: this.bottles, energyKwh: this.energyKwh, refBottles: ref.bottles, refEnergyKwh: ref.energyKwh,
      unnecessaryStops: this.unnecessary, review,
      otherAlerts: this.alerts.filter((a) => !planted.has(a.machine) && (a.to === 'warning' || a.to === 'critical') && a.t >= SHIFT.warm),
      actions: [...this.actions], modelsUsed: this.monitor !== null,
    };
  }
}
