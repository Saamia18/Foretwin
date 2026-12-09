/**
 * Root-cause evaluation on the held-out cascade runs (sudden faults and operator stops, test seeds).
 * Each run is replayed through the live monitor (src/ml/monitor.ts) and the root-cause ranking
 * (src/ml/rootcause.ts) using only observed readings and run states, never the cause labels.
 *
 *  event       sudden fault: the failure sample; operator stop: the stop's first sample
 *  diagnosed   first sample at or after the event with an incident that affects two or more machines
 *              (the cascade has become visible)
 *  top-1       the top-ranked machine at the diagnosis sample is the true root cause
 *  delay       diagnosed - event, in samples (sim-minutes)
 *
 * Writes ml/out/rootcause.json, which export_models.py copies into public/models/metrics.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Monitor } from '../src/ml/monitor';
import type { MlModels } from '../src/ml/models';
import { rankRootCause, type RcResult } from '../src/ml/rootcause';
import { MACHINE_IDS, type MachineId, type RunState } from '../src/sim/types';
import { readRuns } from './lib/rawData';

const rd = <T,>(f: string): T => JSON.parse(readFileSync(join('public', 'models', f), 'utf8')) as T;
const models: MlModels = { anomaly: rd('anomaly.json'), risk: rd('risk.json'), features: rd('features.json') };
const LATER = 30;

const quantile = (v: number[], q: number) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const p = (s.length - 1) * q;
  const lo = Math.floor(p);
  return s[lo]! + (s[Math.min(lo + 1, s.length - 1)]! - s[lo]!) * (p - lo);
};

const runs = readRuns('test').filter((r) => r.kind === 'sudden' || r.kind === 'stop');
interface RunResult {
  run_id: string;
  kind: string;
  machine: MachineId;
  fault_type: string;
  event_t: number;
  diagnosed_t: number | null;
  delay: number | null;
  top1: boolean;
  top1_after_30: boolean | null;
  ranked_after_30: string[];
  ranked: MachineId[];
  chain: string;
}
const results: RunResult[] = [];
for (const run of runs) {
  const event = Number(run.kind === 'sudden' ? run.failAt : run.onset);
  // An operator stop that has already ended by event + LATER has no root cause left to name then.
  const stopEnd = run.kind === 'stop' ? Number(/stop \d+-(\d+)/.exec(run.detail)?.[1] ?? Infinity) : Infinity;
  const truth = run.machine as MachineId;
  const mon = new Monitor(models);
  const len = run.series.M1.length;
  let diagnosed: { t: number; r: RcResult } | null = null;
  let later: RcResult | null = null;
  for (let i = 0; i < len; i++) {
    const t = run.series.M1[i]!.t;
    mon.observe(t, MACHINE_IDS.map((m) => {
      const s = run.series[m][i]!;
      return { machine: m, runState: s.runState as RunState, temp: s.temp, vib: s.vib, press: s.press, energy: s.energy, load: s.load };
    }));
    if (t < event) continue;
    const snap = mon.snapshot();
    const r = rankRootCause(MACHINE_IDS.map((id) => ({ id, runState: snap[id].runState, alert: snap[id].alert, alertSince: snap[id].alertSince, stateSince: snap[id].stateSince })));
    if (!diagnosed && r.incident && r.affected.length >= 2) diagnosed = { t, r };
    if (t === event + LATER) later = r;
    if (diagnosed && t >= event + LATER) break;
  }
  results.push({
    run_id: run.runId, kind: run.kind, machine: truth, fault_type: run.faultType || 'operator_stop', event_t: event,
    diagnosed_t: diagnosed?.t ?? null, delay: diagnosed ? diagnosed.t - event : null,
    top1: diagnosed?.r.root === truth, top1_after_30: stopEnd <= event + LATER ? null : later?.root === truth, ranked_after_30: later?.ranked.slice(0, 3).map((c) => `${c.id}:${c.score.toFixed(1)}`) ?? [], ranked: diagnosed?.r.ranked.slice(0, 3).map((c) => c.id) ?? [],
    chain: diagnosed?.r.chain ?? '',
  });
}

const share = (xs: Array<boolean | null>) => {
  const v = xs.filter((x): x is boolean => x !== null);
  return v.length ? v.filter(Boolean).length / v.length : null;
};
const delays = results.map((r) => r.delay).filter((d): d is number => d !== null);
const byKind = Object.fromEntries(['sudden', 'stop'].map((k) => {
  const rs = results.filter((r) => r.kind === k);
  return [k, { n: rs.length, top1_accuracy: share(rs.map((r) => r.top1)), detection_delay_median: quantile(rs.map((r) => r.delay).filter((d): d is number => d !== null), 0.5) }];
}));
const out = {
  label: 'on simulated held-out runs',
  units: 'sim-minutes (1 sample = 1 sim-minute)',
  rule: 'Replay through the live monitor and rankRootCause (observed readings and run states only). Diagnosed = first sample at or after the event with an incident affecting two or more machines. Top-1 = the top-ranked machine at that sample is the true root cause.',
  n_runs: results.length,
  top1_accuracy: share(results.map((r) => r.top1)),
  top1_accuracy_after_30: share(results.map((r) => r.top1_after_30)),
  n_runs_after_30: results.filter((r) => r.top1_after_30 !== null).length,
  detection_delay: { median: quantile(delays, 0.5), p10: quantile(delays, 0.1), p90: quantile(delays, 0.9), values: delays },
  by_kind: byKind,
  runs: results,
};
mkdirSync(join('ml', 'out'), { recursive: true });
writeFileSync(join('ml', 'out', 'rootcause.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`root cause: ${results.length} cascade runs, top-1 ${(100 * (out.top1_accuracy ?? 0)).toFixed(0)}%, after +${LATER}: ${(100 * (out.top1_accuracy_after_30 ?? 0)).toFixed(0)}%, delay median ${out.detection_delay.median} samples`);
for (const r of results) console.log(`  ${r.run_id} ${r.kind} ${r.machine} ${r.fault_type}: delay ${r.delay}, top-1 ${r.top1 ? 'yes' : 'no'} [${r.ranked.join(' ')}] +30 [${r.ranked_after_30.join(' ')}] ${r.chain}`);
