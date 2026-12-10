/**
 * Shift Manager briefing text and the in-shift alert list. Every number comes from SHIFT and
 * SCORING, so the briefing cannot disagree with how the shift is run and scored. Pure.
 */
import type { AlertLevel } from '../../ml/alerts';
import type { MachineId, RunState } from '../../sim/types';
import { SHIFT } from './engine';
import { SCORING } from './scoring';

export interface Briefing {
  goal: string;
  duration: string;
  actions: { label: string; detail: string }[];
  scoring: string[];
}

const pct = (v: number) => `${Math.round(v * 100)} %`;

export function shiftBriefing(): Briefing {
  const hours = SHIFT.samples / 60;
  const realMin = SHIFT.samples / SHIFT.samplesPerSecond / 60;
  const w = SCORING.weights;
  return {
    goal: 'Keep the bottling line producing through the shift. Three faults appear on different machines: two build up gradually, one is a sudden stop. Spot them and respond.',
    duration: `${hours}-hour shift (${SHIFT.samples} sim-minutes), played in ${realMin} real minutes. You can pause at any time.`,
    actions: [
      { label: 'Inspect', detail: 'see a machine\'s failure risk and anomaly score from the model.' },
      { label: 'Schedule maintenance', detail: `starts in ${SHIFT.maintLead} sim-min, takes ${SHIFT.maintLength}, then the machine is repaired.` },
      { label: 'Stop now', detail: `stops a machine at once for a ${SHIFT.stopLength} sim-min check.` },
      { label: 'Slow the line', detail: `runs the line at ${pct(SHIFT.slowFactor)} speed.` },
      { label: 'Pause / End shift', detail: 'ending early plays out the rest with no further actions.' },
    ],
    scoring: [
      `Output: ${pct(w.output)} of the score.`,
      `Energy per bottle: ${pct(w.energy)}.`,
      `Response time to each fault: ${pct(w.response)}. A response ${SCORING.responseZero} sim-min or more after the problem shows earns nothing.`,
      `Each unnecessary stop costs ${SCORING.stopPenalty} points.`,
    ],
  };
}

export interface HudAlert { id: MachineId; level: AlertLevel | null; runState: RunState }

const RANK: Record<AlertLevel, number> = { critical: 3, warning: 2, watch: 1, normal: 0 };

/** Machines needing attention: any alert above normal, or not running. Most severe first, then by id. */
export function hudAlerts(runStates: Record<MachineId, RunState>, levels: Record<MachineId, AlertLevel> | null): HudAlert[] {
  return (Object.keys(runStates) as MachineId[])
    .map((id) => ({ id, level: levels ? levels[id] : null, runState: runStates[id] }))
    .filter((a) => (a.level !== null && a.level !== 'normal') || a.runState !== 'running')
    .sort((a, b) => (RANK[b.level ?? 'normal'] - RANK[a.level ?? 'normal']) || (Number(b.runState === 'failed') - Number(a.runState === 'failed')) || a.id.localeCompare(b.id));
}
