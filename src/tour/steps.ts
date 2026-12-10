/**
 * First-visit coach tour: the steps and the pure logic for moving through them. A step whose target
 * is not on the current page is skipped. The DOM lookup is passed in as `has`.
 */
export interface TourStep {
  /** Matches a data-tour attribute in the page. */
  target: string;
  title: string;
  body: string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  { target: 'simulated', title: 'Simulated data', body: 'Everything in Foretwin comes from a seeded simulator of a bottling plant, not real sensors.' },
  { target: 'nav', title: 'Pages', body: 'Move between the live twin, training mode, energy, the What-If Lab, the model report and About.' },
  // Live twin
  { target: 'scene', title: 'The 3D plant', body: 'Nine machines, animated from simulator state: speeds, liquid levels and bottle queues. Drag to orbit.' },
  { target: 'sim-controls', title: 'Run controls', body: 'Pause, change the speed, and export the telemetry as CSV or JSON.' },
  { target: 'scenarios', title: 'Scenarios', body: 'Start a named run, such as a sudden filler seizure or a gradual chiller leak.' },
  { target: 'machines', title: 'Machines', body: 'Each machine\'s run state and alert level, in words and icons. Select one for detail.' },
  { target: 'rootcause', title: 'Likely root cause', body: 'When several machines are affected, a ranking of which one probably started it, from run states, alerts and the plant graph.' },
  { target: 'timeline', title: 'Plain alarm vs Foretwin', body: 'When a fixed-threshold alarm and the Foretwin alerts first flagged trouble in the current run.' },
  // Model report
  { target: 'model-missing', title: 'No metrics yet', body: 'Run npm run ml to train the models and write metrics.json. This page only shows numbers from that file.' },
  { target: 'model-baseline', title: 'Baseline vs model', body: 'Fixed thresholds against the models, on simulated held-out runs. Every number is read from metrics.json.' },
  { target: 'model-method', title: 'How these were measured', body: 'The training and test seeds and how the alert thresholds were chosen.' },
  // What-If Lab
  { target: 'lab-break', title: 'Break a machine', body: 'Stop a machine or inject a fault that makes sense for its type, then watch the cascade.' },
  { target: 'lab-output', title: 'Line output', body: 'Throughput and bottles not produced since the break.' },
  { target: 'lab-compare', title: 'Compare actions', body: 'Run copies of the simulator forward on the same seed: carry on, slow the line, or stop for maintenance.' },
  // Energy
  { target: 'energy-run', title: 'Run to analyse', body: 'Pick a simulated run: a healthy shift or one with an energy problem.' },
  { target: 'energy-flags', title: 'Flags and estimated waste', body: 'Idle-running and overload flags with their thresholds, and the extra kWh and cost at an illustrative tariff.' },
  { target: 'energy-schedule', title: 'Scheduling what-if', body: 'Hold machines off at the start of the shift and rerun the simulator to compare peak demand.' },
  // Training trail
  { target: 'trail', title: 'The trail', body: 'Six levels that open in order. Progress is saved in this browser.' },
  { target: 'progress', title: 'Rank and badges', body: 'Your rank comes from completed levels and the Shift Manager assessment.' },
  { target: 'assessment', title: 'Shift Manager', body: 'A timed shift with random faults, graded at the end.' },
  // Top bar, last
  { target: 'demo-button', title: 'Demo', body: 'A hands-free 60-second tour of the live twin.' },
  { target: 'tour-button', title: 'Replay tour', body: 'Open this tour again at any time.' },
];

/** The next step from `from` in direction `dir` whose target is present; null if there is none. */
export function stepFrom(steps: readonly TourStep[], from: number, dir: 1 | -1, has: (target: string) => boolean): number | null {
  for (let i = from + dir; i >= 0 && i < steps.length; i += dir) if (has(steps[i]!.target)) return i;
  return null;
}

/** The first step with a target on this page, or null (no tour on this page). */
export const firstStep = (steps: readonly TourStep[], has: (target: string) => boolean) => stepFrom(steps, -1, 1, has);

/** Indices of the steps present on this page (for the progress dots). */
export function presentSteps(steps: readonly TourStep[], has: (target: string) => boolean): number[] {
  return steps.flatMap((s, i) => (has(s.target) ? [i] : []));
}

export type TourMove = { kind: 'go'; index: number } | { kind: 'finish' } | { kind: 'stay' };

/** Next at the last present step finishes; back at the first present step stays. */
export function move(steps: readonly TourStep[], index: number, dir: 1 | -1, has: (target: string) => boolean): TourMove {
  const to = stepFrom(steps, index, dir, has);
  if (to !== null) return { kind: 'go', index: to };
  return dir === 1 ? { kind: 'finish' } : { kind: 'stay' };
}
