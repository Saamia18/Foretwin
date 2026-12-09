/**
 * Rule-based suggestions: the dominant signal pattern (the explanation's top signals, with
 * direction) plus the alert state and run state map to a suggested action. Advisory only: the twin
 * never acts on these, and every suggestion is phrased as something to consider or check.
 * Rules are tried in order; the first match wins.
 */
import type { MachineType, RunState } from '../sim/types';
import type { AlertLevel } from '../ml/alerts';
import type { Contribution, SignalId } from '../ml/explain';

/** A signal with its direction, e.g. "vib_level+" (higher than usual) or "press_level-". */
export type Sig = `${SignalId}${'+' | '-'}`;

export interface RecInput {
  type: MachineType;
  alert: AlertLevel;
  runState: RunState;
  signals: readonly Contribution[];
  /** This machine is ranked the likely root cause of the current incident. */
  isRoot: boolean;
  /** Short name of the likely root cause when it is another machine. */
  rootName?: string;
}

export interface Rule {
  id: string;
  types?: readonly MachineType[];
  runStates?: readonly RunState[];
  /** Lowest alert level the rule applies to (default watch). */
  minAlert?: AlertLevel;
  /** Every one of these signals must be among the top signals. */
  all?: readonly Sig[];
  /** At least one of these. */
  any?: readonly Sig[];
  /** Only when this machine is (true) or is not (false) the likely root cause. */
  root?: boolean;
  action: string | ((i: RecInput) => string);
  why: string;
}

const LEVEL: Record<AlertLevel, number> = { normal: 0, watch: 1, warning: 2, critical: 3 };

export const RULES: readonly Rule[] = [
  // Cascades: the machine itself is fine.
  { id: 'starved', runStates: ['starved'], minAlert: 'normal', root: false, action: (i) => `No action needed on this machine. Consider restoring the ${i.rootName ?? 'upstream machine'} first.`, why: 'Starved: it has nothing to work on because something upstream stopped.' },
  { id: 'blocked', runStates: ['blocked'], minAlert: 'normal', root: false, action: (i) => `No action needed on this machine. Consider clearing the ${i.rootName ?? 'downstream machine'} first.`, why: 'Blocked: its output has nowhere to go because something downstream stopped.' },
  { id: 'trip-chiller', types: ['filler'], runStates: ['tripped'], minAlert: 'normal', root: false, action: 'Consider checking the chiller and holding product until it is back below the trip limit.', why: 'A filler trip while the chiller is the likely root cause points to a quality hold on warm product.' },
  { id: 'trip-air', types: ['capper', 'packer'], runStates: ['tripped'], minAlert: 'normal', root: false, action: 'Consider checking the compressed-air supply before restarting.', why: 'Capper and packer trip on low air pressure.' },
  { id: 'trip-other', runStates: ['tripped'], minAlert: 'normal', action: 'Check why the machine was stopped before restarting it.', why: 'Tripped: stopped by a protection or an operator, without damage.' },
  { id: 'failed', runStates: ['failed'], minAlert: 'normal', action: 'Isolate and lock out the machine before any inspection, then plan the repair.', why: 'The machine has stopped on its own.' },

  // Signature faults, by machine type.
  { id: 'refrigerant-leak', types: ['chiller'], all: ['press_level-'], any: ['temp_level+', 'temp_trend+'], action: 'Suggest checking the refrigerant charge and leak-testing the circuit.', why: 'Refrigerant pressure falling while the compressor runs hotter is the pattern of a leak.' },
  { id: 'fan-unbalance', types: ['chiller'], any: ['vib_level+', 'vib_erratic+'], action: 'Suggest inspecting the condenser fan for imbalance, debris or a loose blade.', why: 'Vibration growing with speed on the chiller points to the condenser fan.' },
  { id: 'cavitation', types: ['pump'], any: ['press_unsteady+', 'vib_spikes+', 'vib_erratic+'], action: 'Suggest checking the suction side: tank level, inlet valve and strainer (possible cavitation or dry running).', why: 'Unsteady pressure with vibration bursts is the pattern of cavitation.' },
  { id: 'filter-clog', types: ['pump'], any: ['press_level-', 'press_trend-'], action: 'Suggest cleaning or replacing the suction strainer.', why: 'A smooth fall in discharge pressure points to a clogging strainer.' },
  { id: 'agitator-unbalance', types: ['mixer'], any: ['vib_level+', 'vib_erratic+'], action: 'Suggest inspecting the agitator paddle and shaft for imbalance or build-up.', why: 'Vibration growing with agitator speed points to imbalance.' },
  { id: 'mixer-overload', types: ['mixer'], any: ['energy_level+'], action: 'Suggest checking batch viscosity and the agitator seal for drag.', why: 'Extra power draw with heat points to an overloaded agitator.' },
  { id: 'valve-sticking', types: ['filler'], any: ['press_unsteady+'], action: 'Suggest checking the filling valves for sticking and cleaning them at the next stop.', why: 'Unsteady bowl pressure with slower fills points to sticking valves.' },
  { id: 'chuck-wear', types: ['capper'], any: ['vib_erratic+'], action: 'Suggest inspecting the capping chucks for wear and checking cap torque on a sample.', why: 'Erratic vibration and retries point to worn chucks.' },
  { id: 'air-leak-compressor', types: ['compressor'], any: ['press_level-', 'press_trend-'], action: 'Suggest walking the air lines and listening for leaks; the compressor is working harder to hold pressure.', why: 'Receiver pressure falling while power rises is the pattern of an air leak.' },
  { id: 'air-leak-packer', types: ['packer'], any: ['press_level-', 'press_trend-'], action: 'Suggest checking the packer pneumatics (fittings, hoses, cylinders) for leaks.', why: 'Pressure lower at the packer than the supply suggests a local leak.' },
  { id: 'pinion-pitting', types: ['conveyor'], any: ['vib_spikes+'], action: 'Suggest inspecting the gearbox pinion teeth for pitting and taking an oil sample.', why: 'Repeated sharp vibration spikes point to damaged gear teeth.' },
  { id: 'belt-overload', types: ['conveyor'], all: ['energy_level+'], action: 'Suggest checking the belt for debris or a tight guide rail dragging it.', why: 'More power at the same speed means the belt is dragging.' },
  { id: 'labeller-bearing', types: ['labeller'], any: ['vib_level+', 'vib_trend+'], action: 'Suggest inspecting the label drum drive bearing: lubrication and noise at the next safe stop.', why: 'Vibration rising on the labeller drive points to its bearing.' },
  { id: 'compressor-hot', types: ['compressor'], any: ['temp_level+', 'temp_trend+'], action: 'Suggest checking the compressor cooling (fan, cooler fins, oil level).', why: 'The compressor is running hotter than usual.' },

  // Generic patterns.
  { id: 'bearing', all: ['vib_level+'], any: ['temp_level+', 'temp_trend+', 'temp_vib_together+'], action: 'Suggest inspecting the bearing: check lubrication and listen for noise at the next safe stop.', why: 'Vibration and temperature rising together is the classic pattern of bearing wear.' },
  { id: 'bearing-early', any: ['vib_level+', 'vib_trend+'], action: 'Suggest a vibration check of the bearings at the next planned stop.', why: 'Vibration is above its healthy baseline.' },
  { id: 'overheating', any: ['temp_level+', 'temp_trend+'], action: 'Suggest checking cooling and ventilation around the motor.', why: 'The machine is running hotter than usual.' },
  { id: 'pressure-drop', any: ['press_level-', 'press_trend-'], action: 'Suggest checking seals and the line for leaks or wear.', why: 'Pressure is below its healthy baseline.' },
  { id: 'energy', any: ['energy_level+'], action: 'Suggest checking for mechanical drag or an overload.', why: 'Power draw is above its healthy baseline.' },
  { id: 'unclear', action: 'Keep an eye on it; no clear pattern yet.', why: 'The model sees an unusual window, but no single signal stands out.' },
];

const has = (signals: readonly Contribution[], s: Sig) => signals.some((c) => `${c.id}${c.dir === 'up' ? '+' : '-'}` === s);

/** The first rule that matches, or null for a machine with nothing to say (normal and running). */
export function recommend(i: RecInput, rules: readonly Rule[] = RULES): { rule: Rule; action: string } | null {
  if (i.alert === 'normal' && i.runState === 'running') return null;
  for (const r of rules) {
    if (r.types && !r.types.includes(i.type)) continue;
    if (r.runStates ? !r.runStates.includes(i.runState) : i.runState !== 'running' && i.runState !== 'failed') continue;
    if (LEVEL[i.alert] < LEVEL[r.minAlert ?? 'watch']) continue;
    if (r.root !== undefined && r.root !== i.isRoot) continue;
    if (r.all && !r.all.every((s) => has(i.signals, s))) continue;
    if (r.any && !r.any.some((s) => has(i.signals, s))) continue;
    return { rule: r, action: typeof r.action === 'function' ? r.action(i) : r.action };
  }
  return null;
}
