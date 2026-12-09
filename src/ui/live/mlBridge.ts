/**
 * Connects the live simulator to the browser models: owns the Monitor, replays the run so far when
 * the models arrive, ranks the likely root cause each sample and builds the alarm timeline.
 * Fed only what the twin receives over the data link (readings and run states).
 */
import { MACHINES } from '../../sim/config';
import type { FactoryStep } from '../../sim/factory';
import { MACHINE_IDS, type MachineId, type Scenario } from '../../sim/types';
import { ALERT_LEVELS, type AlertLevel } from '../../ml/alerts';
import { Monitor, observationsOf, type AlertChange, type MachineMl } from '../../ml/monitor';
import type { MlModels } from '../../ml/models';
import { rankRootCause, type RcResult } from '../../ml/rootcause';
import type { NewEvent } from './events';
import { machineName, simClock } from './labels';
import { buildTimeline, timelineFault, type AlarmTimeline } from './timeline';

export type MlStatus = 'loading' | 'ready' | 'missing';

export interface LiveMl {
  status: MlStatus;
  machines: Record<MachineId, MachineMl> | null;
  rc: RcResult | null;
  timeline: AlarmTimeline | null;
}

export interface AlertToast {
  id: number;
  level: AlertLevel;
  machine: MachineId;
  title: string;
  text: string;
}

const REPLAY_MAX = 1200;

export class MlBridge {
  status: MlStatus = 'loading';
  private monitor: Monitor | null = null;
  private replay: FactoryStep[] = [];
  private start = 0;
  private rc: RcResult | null = null;
  private diagnosed: number | null = null;

  /** New run: forget everything; replay the run so far if the models are already here. */
  load(steps: readonly FactoryStep[], scenario: Scenario): AlertChange[] {
    this.replay = [];
    this.start = steps[0]?.plant.t ?? 0;
    this.rc = null;
    this.diagnosed = null;
    this.monitor?.reset();
    const changes: AlertChange[] = [];
    for (const s of steps.slice(-REPLAY_MAX)) changes.push(...this.observe(s, scenario));
    return changes;
  }

  /** Models arrived (or not). Returns alert changes from replaying the run so far. */
  attach(models: MlModels | null, scenario: Scenario): AlertChange[] {
    if (!models) {
      this.status = 'missing';
      return [];
    }
    this.monitor = new Monitor(models);
    this.status = 'ready';
    const changes: AlertChange[] = [];
    for (const s of this.replay) changes.push(...this.observeStep(s, scenario));
    return changes;
  }

  get ready(): boolean {
    return this.monitor !== null;
  }

  /** One received sample. */
  observe(step: FactoryStep, scenario: Scenario): AlertChange[] {
    this.replay.push(step);
    if (this.replay.length > REPLAY_MAX) this.replay.shift();
    return this.monitor ? this.observeStep(step, scenario) : [];
  }

  private observeStep(step: FactoryStep, scenario: Scenario): AlertChange[] {
    const mon = this.monitor!;
    const changes = mon.observe(step.plant.t, observationsOf(step.samples));
    const snap = mon.snapshot();
    this.rc = rankRootCause(MACHINE_IDS.map((id) => ({ id, runState: snap[id].runState, alert: snap[id].alert, alertSince: snap[id].alertSince, stateSince: snap[id].stateSince })), simClock);
    const f = timelineFault(scenario);
    const stopped = f ? snap[f.machine].first.stopped : null;
    if (f && stopped !== null && this.diagnosed === null && this.rc.root === f.machine && this.rc.affected.length >= 2) this.diagnosed = step.plant.t;
    return changes;
  }

  /** A fault was injected on this machine: its timeline starts afresh. */
  faultInjected(id: MachineId): void {
    this.monitor?.resetFirst(id);
    this.diagnosed = null;
  }

  levels(): Record<MachineId, AlertLevel> | null {
    if (!this.monitor) return null;
    return Object.fromEntries(MACHINE_IDS.map((id) => [id, this.monitor!.get(id).alert])) as Record<MachineId, AlertLevel>;
  }

  snapshot(scenario: Scenario, now: number): LiveMl {
    if (!this.monitor) return { status: this.status, machines: null, rc: null, timeline: null };
    const machines = this.monitor.snapshot();
    return { status: this.status, machines, rc: this.rc, timeline: buildTimeline(scenario, machines, this.start, now, this.diagnosed) };
  }

  explanationOf(id: MachineId): string {
    const e = this.monitor?.get(id).explanation ?? [];
    return e.length ? e.map((c) => c.text.replace(/ \(.*\)$/, '').toLowerCase()).join(', ') : '';
  }
}

const up = (c: AlertChange) => ALERT_LEVELS.indexOf(c.to) > ALERT_LEVELS.indexOf(c.from);
const WORD: Record<AlertLevel, string> = { normal: 'Normal', watch: 'Watch', warning: 'Warning', critical: 'Critical' };

/** Event-log line for an alert change. */
export function alertEvent(c: AlertChange, why: string): NewEvent {
  const name = machineName(c.machine);
  const text = up(c)
    ? `${name} alert: ${WORD[c.from]} to ${WORD[c.to]}${why ? ` (${why})` : ''}`
    : c.to === 'normal'
      ? `${name} alert cleared`
      : `${name} alert eased: ${WORD[c.from]} to ${WORD[c.to]}`;
  const level = up(c) ? (c.to === 'critical' ? 'crit' : 'warn') : 'ok';
  return { t: c.t, level, text, machine: c.machine };
}

/** Toast for escalations to Warning or Critical only (calm: Watch is log-only). */
export function alertToast(c: AlertChange, why: string, id: number): AlertToast | null {
  if (!up(c) || (c.to !== 'warning' && c.to !== 'critical')) return null;
  return { id, level: c.to, machine: c.machine, title: `${c.machine} ${MACHINES[c.machine].name}: ${WORD[c.to]}`, text: why ? why.charAt(0).toUpperCase() + why.slice(1) + '.' : 'Unusual readings.' };
}
