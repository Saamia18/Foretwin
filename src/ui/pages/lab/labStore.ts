/**
 * What-If Lab state: its own simulator core (separate from the live twin), a fault-free shadow
 * run from the moment of the break for "bottles not produced", the cascade tracker and the
 * forward-run comparison. React reads a snapshot published at most 10 times a second.
 */
import { create } from 'zustand';
import { bottlesIn, CascadeTracker, LAST_MACHINE, type CascadeEntry } from '../../../lab/cascade';
import { cleanCopy, compareActions, type Comparison } from '../../../lab/forward';
import { stepFactory, type FactoryState } from '../../../sim/factory';
import { NAMED_SCENARIOS, type ScenarioName } from '../../../sim/scenario';
import type { FaultType, MachineId, Scenario } from '../../../sim/types';
import { createCore, injectCore, pauseCore, repairCore, speedCore, stopCore, tickCore, toSceneData, type LiveScene } from '../../liveCore';
import type { Speed } from '../../../sim/clock';

const LAB_SEED = 7;

interface LabState {
  name: ScenarioName;
  paused: boolean;
  speed: Speed;
  t: number;
  scene: LiveScene;
  /** Sample of the first break, or null while the plant is untouched. */
  origin: number | null;
  roots: MachineId[];
  timeline: CascadeEntry[];
  lostBottles: number;
  /** Packer throughput now, and what the fault-free shadow would be doing. */
  output: { actual: number; faultFree: number | null };
  comparison: Comparison | null;
  load: (name: ScenarioName) => void;
  breakMachine: (id: MachineId, fault: FaultType | 'stop', severity: number) => void;
  repairMachine: (id: MachineId) => void;
  setPaused: (p: boolean) => void;
  setSpeed: (s: Speed) => void;
  compare: (target: MachineId | null, hours: number) => void;
}

const lab = {
  core: createCore('healthy', LAB_SEED),
  shadow: null as { state: FactoryState; scenario: Scenario } | null,
  tracker: null as CascadeTracker | null,
  roots: new Set<MachineId>(),
  made: 0,
  shadowMade: 0,
  faultFree: null as number | null,
  lastPublish: 0,
};

function packer(step: { samples: { machine: string; throughput: number }[] }) {
  return step.samples.find((s) => s.machine === LAST_MACHINE)?.throughput ?? 0;
}

function onStep(step: Parameters<NonNullable<Parameters<typeof tickCore>[2]>>[0]) {
  lab.tracker?.observe(step);
  if (lab.shadow) {
    const s = stepFactory(lab.shadow.state, lab.shadow.scenario);
    lab.shadow = { ...lab.shadow, state: s.state };
    lab.made += bottlesIn(step);
    lab.shadowMade += bottlesIn(s);
    lab.faultFree = packer(s);
  }
}

function snapshot(): Partial<LabState> {
  const c = lab.core;
  return {
    t: c.last.plant.t,
    scene: toSceneData(c.last),
    timeline: lab.tracker ? [...lab.tracker.entries] : [],
    roots: [...lab.roots],
    origin: lab.tracker?.origin ?? null,
    lostBottles: Math.max(0, lab.shadowMade - lab.made),
    output: { actual: packer(c.last), faultFree: lab.shadow ? lab.faultFree : null },
  };
}

function publish(force = false) {
  const now = performance.now();
  if (!force && now - lab.lastPublish < 100) return;
  lab.lastPublish = now;
  useLab.setState(snapshot());
}

/** Starts the break bookkeeping (shadow, counters, cascade) if this is the first break. */
function beginBreak(root: MachineId, origin: number) {
  lab.roots.add(root);
  if (lab.tracker) return;
  lab.tracker = new CascadeTracker(origin, lab.roots);
  lab.shadow = cleanCopy(lab.core.state, lab.core.scenario);
  lab.made = lab.shadowMade = 0;
  lab.faultFree = null;
}

function loadCore(name: ScenarioName, paused = false, speed: Speed = 1) {
  lab.core = pauseCore(createCore(name, LAB_SEED, speed), paused);
  lab.shadow = null;
  lab.tracker = null;
  lab.roots = new Set();
  const f = NAMED_SCENARIOS[name].fault;
  const sf = lab.core.scenario.faults[0];
  if (f && sf && sf.kind === 'progressive') {
    // Named scenarios open at their key moment; the cascade is read from the fault's onset.
    const origin = Math.min(Math.max(0, sf.onset), lab.core.last.plant.t);
    beginBreak(f.machine, origin);
    for (const s of lab.core.warm) lab.tracker!.observe(s);
  }
}

/** Advances the lab by real elapsed time (called by the page's frame loop). */
export function tickLab(elapsedMs: number) {
  const next = tickCore(lab.core, elapsedMs, onStep);
  if (next === lab.core) return;
  lab.core = next;
  publish();
}

/** Publishes the latest state now (pausing, tests). */
export const flushLab = () => publish(true);

/** The lab's current core, for the break panel (valid faults, repair state). */
export const labCore = () => lab.core;

loadCore('healthy');

export const useLab = create<LabState>((set, get) => ({
  name: 'healthy',
  paused: false,
  speed: 1,
  t: 0,
  scene: toSceneData(lab.core.last),
  origin: null,
  roots: [],
  timeline: [],
  lostBottles: 0,
  output: { actual: 0, faultFree: null },
  comparison: null,
  ...snapshot(),
  load: (name) => {
    loadCore(name, get().paused, get().speed);
    set({ name, comparison: null, ...snapshot() });
  },
  breakMachine: (id, fault, severity) => {
    beginBreak(id, lab.core.state.t);
    lab.core = fault === 'stop' ? stopCore(lab.core, id) : injectCore(lab.core, id, fault, severity);
    set({ comparison: null });
    publish(true);
  },
  repairMachine: (id) => {
    lab.core = repairCore(lab.core, id);
    set({ comparison: null });
    publish(true);
  },
  setPaused: (paused) => { lab.core = pauseCore(lab.core, paused); set({ paused }); publish(true); },
  setSpeed: (speed) => { lab.core = speedCore(lab.core, speed); set({ speed }); },
  compare: (target, hours) => {
    const c = compareActions(lab.core.state, lab.core.scenario, target, hours);
    set({ comparison: c });
  },
}));
