/**
 * Demo tours for the Learn, Energy and What-If Lab pages, in the same {at, run} form as the live
 * twin tour (script.ts). Static captions only describe the page or what to watch; anything that
 * reports an outcome is a captionFrom, generated from the run (pageCaptions.ts).
 */
import { LEARN_HASH, levelHash } from '../learn/routes';
import type { Route } from '../router';
import { TWIN_DEMO, type DemoId, type DemoScript } from './script';

const ADVISORY = 'Advisory only: alerts, flags and what-ifs never control a machine. All data is simulated.';

export const LEARN_DEMO: DemoScript = {
  id: 'learn',
  label: 'Learn',
  seconds: 36,
  steps: [
    { at: 0, run: { do: 'baseline' } },
    { at: 0.2, run: { do: 'caption', text: 'Training mode: six short levels on the same simulator as the live twin, then the Shift Manager assessment.' } },
    { at: 0.5, run: { do: 'highlight', target: 'trail' } },
    { at: 4, run: { do: 'caption', text: 'Levels open in order. Each one has a hook, an explore step in 3D, a task to try, a three-question quiz, a recap and an "Under the hood" panel with the real method and a reference.' } },
    { at: 10, run: { do: 'highlight', target: 'progress' } },
    { at: 10, run: { do: 'caption', text: 'Your rank and badges come from completed levels and the assessment. Progress is stored only in this browser.' } },
    { at: 15, run: { do: 'highlight', target: 'assessment' } },
    { at: 15, run: { do: 'caption', text: 'Shift Manager: a timed shift with random faults. Inspect machines, slow the line, schedule maintenance or stop a machine, and get graded at the end.' } },
    { at: 21, run: { do: 'highlight', target: null } },
    { at: 21, run: { do: 'route', hash: levelHash(1) } },
    { at: 21.2, run: { do: 'caption', text: 'Inside Level 1, Meet the Twin: a guide explains each step, and you move on when the step is done.' } },
    { at: 22, run: { do: 'highlight', target: 'level-step' } },
    { at: 27, run: { do: 'highlight', target: 'scene' } },
    { at: 27, run: { do: 'caption', text: 'This 3D view is the live twin itself, driven by the same seeded simulator.' } },
    { at: 32, run: { do: 'highlight', target: null } },
    { at: 32, run: { do: 'route', hash: LEARN_HASH } },
    { at: 32.2, run: { do: 'caption', text: 'Start at Level 1 when you are ready. The demo only looks around: it never changes your progress.' } },
    { at: 35.5, run: { do: 'end' } },
  ],
};

export const ENERGY_DEMO: DemoScript = {
  id: 'energy',
  label: 'Energy',
  seconds: 46,
  energyRun: 'mixer-overload-filler-stop',
  steps: [
    { at: 0, run: { do: 'baseline' } },
    { at: 0, run: { do: 'camera', view: 'overview' } },
    { at: 0.2, run: { do: 'caption', text: 'The Energy page replays one simulated run and compares each machine\'s power with its healthy baseline. Costs use an illustrative tariff.' } },
    { at: 0.5, run: { do: 'highlight', target: 'energy-run' } },
    { at: 4, run: { do: 'caption', text: 'This run: the syrup mixer is overloaded, then the filler stops for a while. Scrubbing through it, the 3D scene shows the plant minute by minute.' } },
    { at: 4, run: { do: 'camera', view: 'prep' } },
    { at: 4, run: { do: 'energySweep', from: 0, to: 300, seconds: 10 } },
    { at: 14.5, run: { do: 'highlight', target: 'energy-chart' } },
    { at: 14.5, run: { do: 'caption', text: 'The mixer\'s power (solid) against what a healthy mixer draws at the same load (dashed). Shaded spans are flagged.' } },
    { at: 20, run: { do: 'highlight', target: 'energy-flags' } },
    { at: 20, run: { do: 'captionFrom', gen: 'energy-flags' } },
    { at: 25, run: { do: 'click', target: 'energy-flag-top', effect: { do: 'energyTopFlag' } } },
    { at: 26.2, run: { do: 'captionFrom', gen: 'energy-flag' } },
    { at: 31, run: { do: 'highlight', target: 'energy-schedule' } },
    { at: 31, run: { do: 'camera', view: 'overview' } },
    { at: 31, run: { do: 'caption', text: 'Scheduling what-if: hold the syrup mixer off for 30 minutes at the 06:00 start, then rerun the simulator on the same seed.' } },
    { at: 32, run: { do: 'energyDelay', machine: 'M1', minutes: 30 } },
    { at: 34, run: { do: 'click', target: 'energy-schedule-run', effect: { do: 'energySchedule' } } },
    { at: 35.5, run: { do: 'captionFrom', gen: 'energy-schedule' } },
    { at: 42, run: { do: 'highlight', target: null } },
    { at: 42, run: { do: 'caption', text: ADVISORY } },
    { at: 45.5, run: { do: 'end' } },
  ],
};

export const LAB_DEMO: DemoScript = {
  id: 'lab',
  label: 'What-If Lab',
  seconds: 48,
  steps: [
    { at: 0, run: { do: 'baseline' } },
    { at: 0, run: { do: 'camera', view: 'line' } },
    { at: 0.2, run: { do: 'caption', text: 'The What-If Lab runs its own copy of the simulator, separate from the live twin. Break any machine and watch the failure spread.' } },
    { at: 3, run: { do: 'select', machine: 'M5' } },
    { at: 3, run: { do: 'highlight', target: 'lab-break' } },
    { at: 3.2, run: { do: 'caption', text: 'Pick the capper (M5), in the middle of the line, and stop it. Watch both ways: upstream machines can block, downstream machines can starve.' } },
    { at: 6, run: { do: 'click', target: 'lab-stop', effect: { do: 'labBreak', machine: 'M5', fault: 'stop' } } },
    { at: 7.5, run: { do: 'click', target: 'lab-speed-5', effect: { do: 'labSpeed', speed: 5 } } },
    { at: 9, run: { do: 'highlight', target: 'lab-cascade' } },
    { at: 14, run: { do: 'captionFrom', gen: 'lab-cascade' } },
    { at: 19.5, run: { do: 'highlight', target: 'lab-output' } },
    { at: 19.5, run: { do: 'captionFrom', gen: 'lab-output' } },
    { at: 24.5, run: { do: 'highlight', target: 'lab-compare' } },
    { at: 24.5, run: { do: 'caption', text: 'Compare actions: copies of the simulator run forward from now on the same seed, one per action, over the next 4 hours.' } },
    { at: 26.5, run: { do: 'click', target: 'lab-compare-run', effect: { do: 'labCompare', hours: 4 } } },
    { at: 28, run: { do: 'captionFrom', gen: 'lab-compare' } },
    { at: 35, run: { do: 'highlight', target: 'lab-break' } },
    { at: 35, run: { do: 'caption', text: 'Now repair the capper and watch the line restart as the buffers refill.' } },
    { at: 36.5, run: { do: 'click', target: 'lab-repair', effect: { do: 'labRepair', machine: 'M5' } } },
    { at: 41.5, run: { do: 'captionFrom', gen: 'lab-recovery' } },
    { at: 45, run: { do: 'highlight', target: null } },
    { at: 45, run: { do: 'caption', text: ADVISORY } },
    { at: 47.5, run: { do: 'end' } },
  ],
};

export const DEMO_SCRIPTS: Record<DemoId, DemoScript> = { twin: TWIN_DEMO, learn: LEARN_DEMO, energy: ENERGY_DEMO, lab: LAB_DEMO };

/** Which tour the Demo button plays: the page's own, or the live twin tour from pages without one (and from Learn while a shift is underway). */
export function demoFor(route: Route, shiftInProgress: boolean): DemoId {
  if (route === 'learn') return shiftInProgress ? 'twin' : 'learn';
  return route === 'energy' || route === 'lab' ? route : 'twin';
}

/** The page a tour runs on, as a route. */
export const routeOf = (id: DemoId): Route => id;
