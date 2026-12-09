/**
 * Browser store for the live simulator.
 *
 * The simulator core lives in a plain holder, outside React state. The fixed-step loop
 * (useSimLoop) advances it every animation frame; each sample goes into the chart ring buffers
 * and the event log. The store publishes a snapshot at most 10 times a second, and only when
 * something changed, so React never re-renders per frame.
 *
 * Data link: when cut, the simulator keeps running but the UI stops receiving. The snapshot,
 * the scene and the event log freeze, the charts get a gap, and a stale timer counts up.
 */
import { create } from 'zustand';
import type { Speed } from '../sim/clock';
import type { FactoryStep } from '../sim/factory';
import { needsRepair } from '../sim/interventions';
import { NAMED_SCENARIOS, type ScenarioName } from '../sim/scenario';
import { MACHINE_IDS, type FaultType, type MachineId, type Sample } from '../sim/types';
import { fetchModels, type MlModels } from '../ml/models';
import type { AlertChange } from '../ml/monitor';
import { diffEvents, type LogEvent, type NewEvent } from './live/events';
import { telemetryCsv, telemetryFileName, telemetryJson, telemetryRows } from './live/telemetry';
import { MlBridge, alertEvent, alertToast, type AlertToast, type LiveMl } from './live/mlBridge';
import { clearHistory, createHistory, pushGap, pushStep } from './live/history';
import { faultLabel, machineName, mmss } from './live/labels';
import { cartonsIn } from './live/summary';
import {
  createCore, injectCore, pauseCore, repairCore, speedCore, stopCore, tickCore, toSceneData,
  type LiveCore, type LiveScene,
} from './liveCore';

const PUBLISH_MS = 100;
const MAX_EVENTS = 200;
/** Telemetry export keeps the last day of samples (1 sample = 1 sim-minute). */
const MAX_TELEMETRY = 1440;

export interface LiveSnapshot {
  step: FactoryStep;
  byMachine: Record<MachineId, Sample>;
  /** Cartons packed since the view started (fractional). */
  cartons: number;
  /** Machines with something to repair (fault, stop or failure). */
  repairable: Record<MachineId, boolean>;
}

interface LiveState {
  name: ScenarioName;
  paused: boolean;
  speed: Speed;
  scene: LiveScene;
  snap: LiveSnapshot;
  events: readonly LogEvent[];
  /** Bumped on every publish; canvas charts redraw from the ring buffers when it changes. */
  version: number;
  linkUp: boolean;
  /** performance.now() when the link was cut; null while it is up. */
  staleSince: number | null;
  /** Monitor output: scores, alerts, root cause and the alarm timeline. */
  ml: LiveMl;
  toasts: readonly AlertToast[];
  /** Show the simulator's ground truth (fault type, cause) in the detail card. Off by default. */
  showTruth: boolean;
  dismissToast: (id: number) => void;
  setShowTruth: (on: boolean) => void;
  start: (name: ScenarioName) => void;
  pause: () => void;
  resume: () => void;
  setSpeed: (speed: Speed) => void;
  /** Restart the current scenario (or another one) from its start sample. */
  reset: (name?: ScenarioName) => void;
  setLink: (up: boolean) => void;
  stopMachine: (id: MachineId) => void;
  injectFault: (id: MachineId, type: FaultType, severity: number) => void;
  repairMachine: (id: MachineId) => void;
}

/** Mutable live state the loop owns. Never read by React directly. */
const live = {
  core: createCore('healthy'),
  /** Last step the UI has received over the data link. */
  received: null as FactoryStep | null,
  /** Steps received over the data link, newest last, for the telemetry export. */
  telemetry: [] as FactoryStep[],
  cartons: 0,
  events: [] as LogEvent[],
  nextId: 1,
  history: createHistory(),
  dirty: false,
  lastPublish: 0,
  bridge: new MlBridge(),
  toasts: [] as AlertToast[],
  nextToast: 1,
};

const MAX_TOASTS = 3;

/** Alert changes become event-log lines, and (live only) calm toasts for Warning and Critical. */
function onAlerts(changes: readonly AlertChange[], live_: boolean) {
  for (const c of changes) {
    const why = live.bridge.explanationOf(c.machine);
    log(alertEvent(c, why));
    const toast = live_ ? alertToast(c, why, live.nextToast++) : null;
    if (toast) live.toasts = [...live.toasts, toast].slice(-MAX_TOASTS);
  }
}

function sortEvents() {
  live.events.sort((a, b) => a.t - b.t || a.id - b.id);
}

/** Ring buffers the canvas charts draw from. */
export const liveHistory = live.history;

function log(e: NewEvent | NewEvent[]) {
  for (const x of Array.isArray(e) ? e : [e]) live.events.push({ ...x, id: live.nextId++ });
  if (live.events.length > MAX_EVENTS) live.events.splice(0, live.events.length - MAX_EVENTS);
  live.dirty = true;
}

function snapshotOf(step: FactoryStep): LiveSnapshot {
  const byMachine = Object.fromEntries(step.samples.map((s) => [s.machine, s])) as Record<MachineId, Sample>;
  const { state, scenario } = live.core;
  const repairable = Object.fromEntries(MACHINE_IDS.map((id) => [id, needsRepair(state, scenario, id)])) as Record<MachineId, boolean>;
  return { step, byMachine, cartons: live.cartons, repairable };
}

/** Called for every simulated sample. */
function onStep(step: FactoryStep) {
  live.cartons += cartonsIn(step);
  if (useLiveSim.getState().linkUp) {
    log(diffEvents(live.received, step));
    pushStep(live.history, step);
    live.received = step;
    keepTelemetry(step);
    onAlerts(live.bridge.observe(step, live.core.scenario), true);
  } else {
    pushGap(live.history);
  }
  live.dirty = true;
}

function keepTelemetry(step: FactoryStep) {
  live.telemetry.push(step);
  if (live.telemetry.length > MAX_TELEMETRY) live.telemetry.splice(0, live.telemetry.length - MAX_TELEMETRY);
}

/** Received telemetry as CSV or JSON, every row marked simulated. */
export function telemetryExport(format: 'csv' | 'json'): { name: string; text: string; mime: string } {
  const steps = live.telemetry;
  const rows = telemetryRows(steps, live.core.name, live.core.seed);
  const t0 = steps[0]?.plant.t ?? 0;
  const t1 = steps[steps.length - 1]?.plant.t ?? 0;
  const text = format === 'csv' ? telemetryCsv(rows) : telemetryJson(rows, live.core.name, live.core.seed);
  return { name: telemetryFileName(live.core.name, t0, t1, format), text, mime: format === 'csv' ? 'text/csv' : 'application/json' };
}

function publish(now = performance.now()) {
  live.lastPublish = now;
  live.dirty = false;
  const s = useLiveSim.getState();
  const received = live.received ?? live.core.last;
  const patch: Partial<LiveState> = { events: live.events.slice(), version: s.version + 1, toasts: live.toasts };
  // While the link is down, the operator still sees which machines can be repaired (that is local),
  // but readings and run states stay frozen at the last received sample.
  patch.snap = s.linkUp ? snapshotOf(received) : { ...s.snap, repairable: snapshotOf(s.snap.step).repairable };
  if (s.linkUp && (received !== s.snap.step || s.ml.status !== live.bridge.status)) {
    patch.scene = toSceneData(received, live.bridge.levels());
    patch.ml = live.bridge.snapshot(live.core.scenario, received.plant.t);
  }
  useLiveSim.setState(patch);
}

function load(core: LiveCore) {
  live.core = core;
  live.received = core.last;
  live.telemetry = core.warm.slice(-MAX_TELEMETRY);
  live.cartons = 0;
  live.events = [];
  clearHistory(live.history);
  for (const step of core.warm) pushStep(live.history, step);
  live.toasts = [];
  const sc = NAMED_SCENARIOS[core.name];
  log({ t: core.last.plant.t, level: 'info', text: sc.fault ? `Scenario loaded: ${sc.label} on ${machineName(sc.fault.machine)}` : 'Scenario loaded: normal baseline, all machines healthy' });
  // A scenario that opens at its key moment (a sudden stop) logs what changed on that sample.
  if (core.warm.length >= 2) log(diffEvents(core.warm[core.warm.length - 2]!, core.last));
  // The monitor sees the whole run so far, so alerts raised before the view opened are in the log.
  onAlerts(live.bridge.load(core.warm, core.scenario), false);
  sortEvents();
  useLiveSim.setState({ snap: snapshotOf(core.last), name: core.name });
  publish();
  useLiveSim.setState({ scene: toSceneData(core.last, live.bridge.levels()), ml: live.bridge.snapshot(core.scenario, core.last.plant.t) });
}

const initialStep = live.core.last;

export const useLiveSim = create<LiveState>((set, get) => ({
  name: live.core.name,
  paused: false,
  speed: 1,
  scene: toSceneData(initialStep),
  snap: snapshotOf(initialStep),
  events: [],
  version: 0,
  linkUp: true,
  staleSince: null,
  ml: { status: 'loading', machines: null, rc: null, timeline: null },
  toasts: [],
  showTruth: false,
  dismissToast: (id) => {
    live.toasts = live.toasts.filter((t) => t.id !== id);
    set({ toasts: live.toasts });
  },
  setShowTruth: (showTruth) => set({ showTruth }),
  start: (name) => get().reset(name),
  pause: () => {
    live.core = pauseCore(live.core, true);
    set({ paused: true });
  },
  resume: () => {
    live.core = pauseCore(live.core, false);
    set({ paused: false });
  },
  setSpeed: (speed) => {
    live.core = speedCore(live.core, speed);
    set({ speed });
  },
  reset: (name) => {
    const { speed, paused } = get();
    load(pauseCore(createCore(name ?? live.core.name, live.core.seed, speed), paused));
  },
  setLink: (up) => {
    const s = get();
    if (up === s.linkUp) return;
    const t = live.core.last.plant.t;
    if (!up) {
      set({ linkUp: false, staleSince: performance.now() });
      log({ t, level: 'warn', text: 'Data link cut: readings frozen at the last received sample' });
    } else {
      const secs = s.staleSince === null ? 0 : (performance.now() - s.staleSince) / 1000;
      set({ linkUp: true, staleSince: null });
      log({ t, level: 'ok', text: `Data link restored after ${mmss(secs)}` });
      // Catch up: state changes that happened while the link was down.
      log(diffEvents(live.received, live.core.last));
      live.received = live.core.last;
    }
    publish();
  },
  stopMachine: (id) => {
    live.core = stopCore(live.core, id);
    log({ t: live.core.state.t, level: 'warn', text: `Operator stop on ${machineName(id)}`, machine: id });
    publish();
  },
  injectFault: (id, type, severity) => {
    live.core = injectCore(live.core, id, type, severity);
    live.bridge.faultInjected(id);
    log({ t: live.core.state.t, level: 'crit', text: `Fault injected on ${machineName(id)}: ${faultLabel(type).toLowerCase()}`, machine: id });
    publish();
  },
  repairMachine: (id) => {
    live.core = repairCore(live.core, id);
    log({ t: live.core.state.t, level: 'ok', text: `${machineName(id)} repaired`, machine: id });
    publish();
  },
}));

// First load: history, the opening log line and the published snapshot.
load(live.core);

/** Debug snapshot for the QA scripts (demo mode only): run states and edge fills. */
function publishDebug(scene: LiveScene, name: string) {
  (window as unknown as { __foretwin?: unknown }).__foretwin = {
    scenario: name,
    t: scene.plant.t,
    runState: Object.fromEntries(Object.entries(scene.machines).map(([k, v]) => [k, v.runState])),
    fill: Object.fromEntries(Object.entries(scene.edges).map(([k, v]) => [k, v.fill])),
  };
}

/**
 * One loop iteration: advance the simulator by real elapsed ms and publish if due. `now` is the
 * caller's clock (performance.now() in the browser, a simulated clock in headless tests).
 * Returns true when it published.
 */
export function tickLive(elapsedMs: number, now: number): boolean {
  live.core = tickCore(live.core, elapsedMs, onStep);
  if (live.dirty && now - live.lastPublish >= PUBLISH_MS) {
    publish(now);
    return true;
  }
  return false;
}

/** Starts the fixed-step rAF loop; returns a stop function. One loop at a time (see useSimLoop). */
export function runLiveLoop(opts: { debug?: boolean } = {}): () => void {
  let raf = 0;
  let last = performance.now();
  const frame = (now: number) => {
    const elapsed = now - last;
    last = now;
    if (tickLive(document.hidden ? 0 : elapsed, now) && opts.debug) publishDebug(useLiveSim.getState().scene, live.core.name);
    raf = requestAnimationFrame(frame);
  };
  if (opts.debug) publishDebug(useLiveSim.getState().scene, live.core.name);
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

let modelsRequested = false;

/** Fetches the exported models once and replays the run so far through the monitor. */
export function ensureModels(): void {
  if (modelsRequested) return;
  modelsRequested = true;
  void fetchModels(import.meta.env.BASE_URL).then(attachModels);
}

/** Hands the models (or null when missing) to the monitor and replays the run so far. */
export function attachModels(models: MlModels | null): void {
  onAlerts(live.bridge.attach(models, live.core.scenario), false);
  sortEvents();
  publish();
}

/** Current sim time even between publishes (for the stale timer and the action card). */
export const liveSimTime = () => live.core.last.plant.t;
