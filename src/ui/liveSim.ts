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
import { diffEvents, type LogEvent, type NewEvent } from './live/events';
import { clearHistory, createHistory, pushGap, pushStep } from './live/history';
import { faultLabel, machineName, mmss } from './live/labels';
import { cartonsIn } from './live/summary';
import {
  createCore, injectCore, pauseCore, repairCore, speedCore, stopCore, tickCore, toSceneData,
  type LiveCore, type LiveScene,
} from './liveCore';

const PUBLISH_MS = 100;
const MAX_EVENTS = 200;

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
  cartons: 0,
  events: [] as LogEvent[],
  nextId: 1,
  history: createHistory(),
  dirty: false,
  lastPublish: 0,
};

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
  } else {
    pushGap(live.history);
  }
  live.dirty = true;
}

function publish(now = performance.now()) {
  live.lastPublish = now;
  live.dirty = false;
  const s = useLiveSim.getState();
  const received = live.received ?? live.core.last;
  const patch: Partial<LiveState> = { events: live.events.slice(), version: s.version + 1 };
  // While the link is down, the operator still sees which machines can be repaired (that is local),
  // but readings and run states stay frozen at the last received sample.
  patch.snap = s.linkUp ? snapshotOf(received) : { ...s.snap, repairable: snapshotOf(s.snap.step).repairable };
  if (s.linkUp && received !== s.snap.step) patch.scene = toSceneData(received);
  useLiveSim.setState(patch);
}

function load(core: LiveCore) {
  live.core = core;
  live.received = core.last;
  live.cartons = 0;
  live.events = [];
  clearHistory(live.history);
  for (const step of core.warm) pushStep(live.history, step);
  const sc = NAMED_SCENARIOS[core.name];
  log({ t: core.last.plant.t, level: 'info', text: sc.fault ? `Scenario loaded: ${sc.label} on ${machineName(sc.fault.machine)}` : 'Scenario loaded: normal baseline, all machines healthy' });
  publish();
  useLiveSim.setState({ scene: toSceneData(core.last), name: core.name });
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

/** Starts the fixed-step rAF loop; returns a stop function. One loop at a time (see useSimLoop). */
export function runLiveLoop(opts: { debug?: boolean } = {}): () => void {
  let raf = 0;
  let last = performance.now();
  const frame = (now: number) => {
    const elapsed = now - last;
    last = now;
    live.core = tickCore(live.core, document.hidden ? 0 : elapsed, onStep);
    if (live.dirty && now - live.lastPublish >= PUBLISH_MS) {
      publish(now);
      if (opts.debug) publishDebug(useLiveSim.getState().scene, live.core.name);
    }
    raf = requestAnimationFrame(frame);
  };
  if (opts.debug) publishDebug(useLiveSim.getState().scene, live.core.name);
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

/** Current sim time even between publishes (for the stale timer and the action card). */
export const liveSimTime = () => live.core.last.plant.t;
