/**
 * Captions for the Energy and Lab tours, generated from what the run produced: the energy
 * analysis and schedule rerun, and the lab's cascade, output counters and forward comparison.
 * Like captions.ts, nothing here claims an outcome in advance; if nothing changed, it says so.
 */
import type { FlagInterval } from '../energy/analysis';
import type { ScheduleComparison } from '../energy/schedule';
import type { CascadeEntry } from '../lab/cascade';
import { ACTION_LABEL, type Comparison } from '../lab/forward';
import { MACHINES } from '../sim/config';
import { MACHINE_IDS, type MachineId, type RunState } from '../sim/types';
import { simClock } from '../ui/live/labels';

const short = (id: MachineId) => MACHINES[id].short.toLowerCase();
const fmt = (v: number) => Math.round(v).toLocaleString('en-GB');
const kwh = (v: number) => `${v.toFixed(2)} kWh`;
const KIND = { 'idle-running': 'idle-running', overload: 'overload' } as const;

function list(xs: string[]): string {
  return xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/** The flag with the most excess energy (ties: the earliest). */
export function topFlag(flags: readonly FlagInterval[]): FlagInterval | null {
  return flags.reduce<FlagInterval | null>((best, f) => (!best || f.excessKwh > best.excessKwh ? f : best), null);
}

export function energyFlagsCaption(flags: readonly FlagInterval[]): string {
  if (!flags.length) return 'No idle-running or overload flags in this run.';
  const machines = [...new Set(flags.map((f) => f.machine))];
  const total = flags.reduce((p, f) => p + f.excessKwh, 0);
  const kinds = [...new Set(flags.map((f) => KIND[f.kind]))];
  return `${flags.length} flag${flags.length === 1 ? '' : 's'} (${list(kinds)}) on the ${list(machines.map(short))}, ${kwh(total)} above the healthy baseline while flagged. Each flag needs several samples in a row.`;
}

export function energyFlagCaption(flags: readonly FlagInterval[]): string {
  const f = topFlag(flags);
  if (!f) return 'No flags to open in this run.';
  return `The largest: ${KIND[f.kind]} on the ${short(f.machine)} from ${simClock(f.start)} to ${simClock(f.end)}, ${kwh(f.excessKwh)} extra. The scene jumps to that minute.`;
}

export function energyScheduleCaption(s: ScheduleComparison | null): string {
  if (!s) return 'The scheduling rerun has not finished.';
  const { base: a, shifted: b } = s;
  const dPeak = b.peakKw - a.peakKw;
  const when = a.peakAt === b.peakAt ? `, at ${simClock(a.peakAt)} in both runs` : '';
  const peak = Math.abs(dPeak) < 0.05
    ? `Peak demand stays at ${a.peakKw.toFixed(1)} kW${when}`
    : `Peak demand goes from ${a.peakKw.toFixed(1)} to ${b.peakKw.toFixed(1)} kW${when}`;
  const dB = Math.round(b.bottles - a.bottles);
  const bottles = dB === 0 ? 'the same number of bottles packed' : `${fmt(Math.abs(dB))} ${dB < 0 ? 'fewer' : 'more'} bottles packed`;
  return `${peak}, with ${b.kwh.toFixed(0)} kWh instead of ${a.kwh.toFixed(0)} and ${bottles}. A later start does not always lower the peak.`;
}

export function labCascadeCaption(timeline: readonly CascadeEntry[]): string {
  const root = timeline.find((e) => e.root);
  const others = [...timeline].filter((e) => !e.root).sort((x, y) => x.after - y.after);
  if (!root) return 'Nothing has stopped yet in the lab.';
  if (!others.length) return `The ${short(root.machine)} stopped. No other machine has stopped yet.`;
  const parts = others.map((e) => `the ${short(e.machine)} ${e.state} after ${e.after} min`);
  return `The ${short(root.machine)} stopped. Then ${list(parts)}, from the cascade tracker.`;
}

export function labOutputCaption(lost: number, output: { actual: number; faultFree: number | null }, t: number): string {
  const pct = (v: number) => `${Math.round(v * 100)} %`;
  const ff = output.faultFree !== null ? ` against ${pct(output.faultFree)} in a fault-free copy of the same run` : '';
  return `By ${simClock(t)}, ${fmt(lost)} bottles not produced, and still counting. The packer is at ${pct(output.actual)} of rated output${ff}.`;
}

export function labCompareCaption(c: Comparison | null): string {
  if (!c) return 'The comparison has not run.';
  const parts = c.outcomes.map((o) => `${ACTION_LABEL[o.action].replace(/ \(.*\)$/, '').toLowerCase()} ${fmt(o.lostBottles)}`);
  return `Bottles lost over the next ${c.samples / 60} h: ${parts.join(', ')}. Forward simulator runs, not a prediction.`;
}

export function labRecoveryCaption(states: Record<MachineId, RunState>, t: number): string {
  const running = MACHINE_IDS.filter((id) => states[id] === 'running').length;
  const notRunning = MACHINE_IDS.filter((id) => states[id] !== 'running').map((id) => `${short(id)} ${states[id]}`);
  const rest = notRunning.length ? ` Still not running: ${list(notRunning)}.` : '';
  return `At ${simClock(t)}, ${running} of ${MACHINE_IDS.length} machines are running again.${rest}`;
}
