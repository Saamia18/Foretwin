/**
 * What each tour does to the real stores: its starting state, how it pauses and resumes, its
 * page-specific actions and captions, and how it leaves the page when it stops. Used by the
 * browser runner; kept separate so the runner stays about timing, cursor and DOM.
 */
import { useSceneStore } from '../three/sceneStore';
import { MACHINE_IDS, type MachineId, type RunState } from '../sim/types';
import { useLiveSim } from '../ui/liveSim';
import { useEnergy } from '../ui/pages/energy/energyStore';
import { useLab } from '../ui/pages/lab/labStore';
import {
  energyFlagCaption, energyFlagsCaption, energyScheduleCaption, labCascadeCaption, labCompareCaption, labOutputCaption, labRecoveryCaption, topFlag,
} from './pageCaptions';
import type { CaptionGen, DemoAction, DemoScript } from './script';

/** The live twin's clean baseline: healthy plant at 1x, link up, camera on the overview, nothing open. */
export function twinBaseline(): void {
  const sim = useLiveSim.getState();
  sim.setLink(true);
  sim.setSpeed(1);
  sim.start('healthy');
  sim.resume();
  const scene = useSceneStore.getState();
  scene.closeCard();
  scene.focus('overview');
}

/** The Energy page as the visitor left it, restored when the tour stops. */
let energyBefore: Pick<ReturnType<typeof useEnergy.getState>, 'name' | 'at' | 'delays'> | null = null;
let selectedBefore: MachineId | null = null;
/** Whether the tour paused the live simulator (so resume only undoes its own pause). */
let pausedLive = false;

export function setup(script: DemoScript): void {
  const scene = useSceneStore.getState();
  selectedBefore = scene.selected;
  scene.closeCard();
  switch (script.id) {
    case 'twin':
      return twinBaseline();
    case 'learn':
      if (!/^#\/learn\/?$/.test(window.location.hash)) window.location.hash = '#/learn';
      return;
    case 'energy': {
      const e = useEnergy.getState();
      energyBefore = { name: e.name, at: e.at, delays: e.delays };
      if (script.energyRun && e.name !== script.energyRun) e.load(script.energyRun);
      useEnergy.setState({ at: 0, delays: {}, schedule: null });
      return scene.select('M1');
    }
    case 'lab': {
      const l = useLab.getState();
      l.setPaused(false);
      l.setSpeed(1);
      l.load('healthy');
      return;
    }
  }
}

/** Leaves the page in a clean state: the twin at its baseline, the lab reset, the energy page restored, Learn back on the trail. */
export function teardown(script: DemoScript): void {
  pausedLive = false;
  const scene = useSceneStore.getState();
  if (scene.following) scene.stopFollow();
  switch (script.id) {
    case 'twin':
      return twinBaseline();
    case 'learn':
      if (/^#\/learn\/\d/.test(window.location.hash)) window.location.hash = '#/learn';
      return;
    case 'energy':
      if (energyBefore) {
        const e = useEnergy.getState();
        if (e.name !== energyBefore.name) e.load(energyBefore.name);
        useEnergy.setState({ at: energyBefore.at, delays: energyBefore.delays, schedule: null });
        energyBefore = null;
      }
      break;
    case 'lab': {
      const l = useLab.getState();
      l.setPaused(false);
      l.setSpeed(1);
      l.load('healthy');
      break;
    }
  }
  if (selectedBefore) scene.select(selectedBefore);
}

/** Freezes whatever the tour's page is animating (the live simulator, or the lab's). */
export function pausePage(script: DemoScript): void {
  if (script.id === 'lab') return useLab.getState().setPaused(true);
  if (script.id === 'twin' || script.id === 'learn') {
    const sim = useLiveSim.getState();
    if (!sim.paused) { sim.pause(); pausedLive = true; }
  }
}

export function resumePage(script: DemoScript): void {
  if (script.id === 'lab') return useLab.getState().setPaused(false);
  if (pausedLive) { useLiveSim.getState().resume(); pausedLive = false; }
}

/** Page actions (route, energy and lab). Returns false for actions this module does not handle. */
export function performPage(a: DemoAction): boolean {
  const scene = useSceneStore.getState();
  switch (a.do) {
    case 'route':
      window.location.hash = a.hash;
      return true;
    case 'energySweep':
      useEnergy.getState().setAt(a.from);
      return true;
    case 'energyTopFlag': {
      const f = topFlag(useEnergy.getState().analysis.flags);
      if (f) { scene.select(f.machine); useEnergy.getState().setAt(f.start); scene.focus(f.machine); }
      return true;
    }
    case 'energyDelay':
      useEnergy.getState().setDelay(a.machine, a.minutes);
      return true;
    case 'energySchedule':
      useEnergy.getState().runSchedule();
      return true;
    case 'labSpeed':
      useLab.getState().setSpeed(a.speed);
      return true;
    case 'labBreak':
      scene.select(a.machine);
      useLab.getState().breakMachine(a.machine, a.fault, 0.5);
      return true;
    case 'labRepair':
      useLab.getState().repairMachine(a.machine);
      return true;
    case 'labCompare': {
      const l = useLab.getState();
      l.compare((l.roots[l.roots.length - 1] as MachineId | undefined) ?? scene.selected, a.hours);
      return true;
    }
    default:
      return false;
  }
}

/** Energy sweep position at demo time t, or null when the sweep is not running. */
export function sweepAt(a: Extract<DemoAction, { do: 'energySweep' }>, startedAt: number, t: number): number | null {
  const k = (t - startedAt) / a.seconds;
  if (k < 0 || k > 1) return null;
  return Math.round(a.from + (a.to - a.from) * k);
}

/** Captions for the page tours, from the energy and lab stores; null for live-twin captions. */
export function pageCaption(gen: CaptionGen): string | null {
  const e = useEnergy.getState();
  const l = useLab.getState();
  switch (gen) {
    case 'energy-flags': return energyFlagsCaption(e.analysis.flags);
    case 'energy-flag': return energyFlagCaption(e.analysis.flags);
    case 'energy-schedule': return energyScheduleCaption(e.schedule);
    case 'lab-cascade': return labCascadeCaption(l.timeline);
    case 'lab-output': return labOutputCaption(l.lostBottles, l.output, l.t);
    case 'lab-compare': return labCompareCaption(l.comparison);
    case 'lab-recovery':
      return labRecoveryCaption(Object.fromEntries(MACHINE_IDS.map((id) => [id, l.scene.machines[id].runState])) as Record<MachineId, RunState>, l.t);
    default: return null;
  }
}
