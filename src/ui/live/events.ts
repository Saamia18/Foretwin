/**
 * The event log: one line per run-state change, read from consecutive simulator steps, plus the
 * operator actions (stop, fault, repair) the store adds. Pure. Root causes come from the
 * simulator's cause_machine, never guessed here.
 */
import { MACHINES } from '../../sim/config';
import type { FactoryStep } from '../../sim/factory';
import { ROLES } from '../../sim/graph';
import type { MachineId, Sample } from '../../sim/types';
import { faultLabel, machineName } from './labels';

export type EventLevel = 'ok' | 'info' | 'warn' | 'crit';

export interface LogEvent {
  id: number;
  /** Sim sample the event belongs to. */
  t: number;
  level: EventLevel;
  text: string;
  machine?: MachineId;
}

export type NewEvent = Omit<LogEvent, 'id'>;

const lower = (id: MachineId) => MACHINES[id].name.toLowerCase();

function causeWords(cause: MachineId, byId: Record<string, Sample>): string {
  const c = byId[cause];
  const down = c && c.runState !== 'running';
  return `${lower(cause)} ${down ? 'stopped' : 'not keeping up'}`;
}

/** Why a machine is in its run state, in a few words. */
export function reason(s: Sample, byId: Record<string, Sample>): string {
  const own = s.faultType && s.faultType !== 'induced' ? s.faultType : '';
  switch (s.runState) {
    case 'failed':
      return own ? faultLabel(own).toLowerCase() : 'broken down';
    case 'tripped':
      if (s.cause === ROLES.chiller) return `quality hold, product too warm (${lower(ROLES.chiller)})`;
      if (s.cause === ROLES.airSource) return `low air pressure (${lower(ROLES.airSource)})`;
      if (own === 'air_leak') return 'low air pressure at the machine';
      return 'stopped by operator';
    case 'starved':
      return s.cause ? causeWords(s.cause, byId) : 'nothing to work on';
    case 'blocked': {
      const why = s.cause ? causeWords(s.cause, byId) : 'nowhere to put output';
      return s.machine === 'M1' ? `tank full, ${why}` : why;
    }
    default:
      return '';
  }
}

const LEVEL = { running: 'ok', starved: 'warn', blocked: 'warn', tripped: 'warn', failed: 'crit' } as const;

/** Run-state changes from prev to next, root causes first. prev = null logs nothing. */
export function diffEvents(prev: FactoryStep | null, next: FactoryStep): NewEvent[] {
  if (!prev) return [];
  const before = Object.fromEntries(prev.samples.map((s) => [s.machine, s]));
  const byId = Object.fromEntries(next.samples.map((s) => [s.machine, s]));
  const out: Array<NewEvent & { rank: number }> = [];
  for (const s of next.samples) {
    const p = before[s.machine];
    if (!p || p.runState === s.runState) continue;
    const name = machineName(s.machine);
    const text = s.runState === 'running' ? `${name} running again` : `${name} ${s.runState}: ${reason(s, byId)}`;
    out.push({ t: next.plant.t, level: LEVEL[s.runState], text, machine: s.machine, rank: s.cause ? 1 : 0 });
  }
  return out.sort((a, b) => a.rank - b.rank).map(({ rank: _r, ...e }) => e);
}
