/**
 * Likely root cause. When machines alert or stop, rank which one most likely started it, from
 * what an operator can observe: the plant graph, run states, alert levels and when each began.
 * Never reads the simulator's cause labels.
 *
 * Score = own evidence (failed, alerting, tripped; starved or blocked counts for little)
 *       + how many other affected machines it explains through the graph
 *         (starved machines downstream, blocked machines upstream, utility or carrier targets)
 *       + earliness (the earliest onset among candidates gets the most)
 *       - a penalty when an earlier abnormal machine on a utility or carrier edge explains it.
 */
import { MACHINES } from '../sim/config';
import { EDGES, MATERIAL_CHAIN } from '../sim/graph';
import { MACHINE_IDS, type MachineId, type RunState } from '../sim/types';
import type { AlertLevel } from './alerts';

export interface RcInput {
  id: MachineId;
  runState: RunState;
  alert: AlertLevel;
  /** Sample at which the current alert episode began (null if normal). */
  alertSince: number | null;
  /** Sample at which the current run state began. */
  stateSince: number;
}

export interface RcCandidate {
  id: MachineId;
  score: number;
  reasons: string[];
}

export interface RcResult {
  incident: boolean;
  root: MachineId | null;
  ranked: RcCandidate[];
  /** Plain-words chain of effects, e.g. "Filler stopped, then capper, labeller and packer starved, while the mixer tank filled." */
  chain: string;
  /** Machines affected (not running normally, or alerting). */
  affected: MachineId[];
}

export const RC_WEIGHTS = {
  own: { failed: 4, tripped: 2.5, critical: 3, warning: 2.5, watch: 1.2, idleOnly: 0.3, supply: 2 },
  explains: 1,
  earliness: 1,
  explainedPenalty: 2.5,
} as const;

const pos = (id: MachineId) => MATERIAL_CHAIN.indexOf(id);
/** Utility loss trips its users (low air, quality hold); a carrier stop starves the machines on its belts. */
const hitBySupply = (src: MachineId, target: RcInput) => {
  const e = EDGES.find((x) => x.kind !== 'material' && x.from === src && x.to === target.id);
  if (!e) return false;
  return e.kind === 'carrier' ? target.runState === 'starved' : down(target.runState);
};
const supplyTargets = (id: MachineId) => EDGES.filter((e) => e.kind !== 'material' && e.from === id).map((e) => e.to as MachineId);
const supplySources = (id: MachineId) => EDGES.filter((e) => e.kind !== 'material' && e.to === id).map((e) => e.from as MachineId);
const lower = (id: MachineId) => MACHINES[id].short.toLowerCase();
const down = (r: RunState) => r === 'failed' || r === 'tripped';
const idle = (r: RunState) => r === 'starved' || r === 'blocked';

function list(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Can `c` explain the state of `e` through the graph? */
function explains(c: RcInput, e: RcInput, inferred = false): boolean {
  if (c.id === e.id) return false;
  // A machine with no evidence of its own (running normally, or only starved or blocked) explains
  // nothing, unless it was inferred from its stopped targets.
  if (c.alert === 'normal' && (c.runState === 'running' || idle(c.runState)) && !inferred) return false;
  if (inferred) return hitBySupply(c.id, e);
  if (supplyTargets(c.id).includes(e.id)) return e.runState !== 'running' || e.alert !== 'normal';
  const pc = pos(c.id);
  const pe = pos(e.id);
  if (pc < 0 || pe < 0) return false;
  if (e.runState === 'starved') return pc < pe;
  if (e.runState === 'blocked') return pc > pe;
  return false;
}

function onset(m: RcInput): number {
  const a = m.alertSince ?? Infinity;
  const s = m.runState !== 'running' ? m.stateSince : Infinity;
  return Math.min(a, s);
}

export function rankRootCause(machines: readonly RcInput[], clock: (t: number) => string = (t) => `sample ${t}`): RcResult {
  const W = RC_WEIGHTS;
  const by = Object.fromEntries(machines.map((m) => [m.id, m])) as Record<MachineId, RcInput>;
  const affected = machines.filter((m) => m.runState !== 'running' || m.alert !== 'normal');
  if (!affected.length) return { incident: false, root: null, ranked: [], chain: '', affected: [] };

  const own = (m: RcInput): number => {
    if (m.runState === 'failed') return W.own.failed;
    const a = m.alert === 'critical' ? W.own.critical : m.alert === 'warning' ? W.own.warning : m.alert === 'watch' ? W.own.watch : 0;
    if (m.runState === 'tripped') return Math.max(W.own.tripped, a);
    if (a) return a;
    return idle(m.runState) ? W.own.idleOnly : 0;
  };

  const cands = new Map<MachineId, RcInput>();
  for (const m of affected) cands.set(m.id, m);
  // A utility or carrier source with two or more tripped targets that nothing else explains is a
  // candidate even if its own readings look fine (a common supply is the simplest explanation).
  const inferred = new Set<MachineId>();
  for (const id of MACHINE_IDS) {
    if (!by[id] || cands.has(id)) continue;
    const hit = supplyTargets(id).filter((t) => by[t] && hitBySupply(id, by[t]) && !affected.some((o) => o.id !== t && own(o) > W.own.idleOnly && explains(o, by[t])));
    if (hit.length >= 2) {
      cands.set(id, by[id]);
      inferred.add(id);
    }
  }

  const onsets = [...cands.values()].map(onset).filter(Number.isFinite);
  const first = Math.min(...onsets);
  const last = Math.max(...onsets);

  const ranked: RcCandidate[] = [...cands.values()].map((c) => {
    const reasons: string[] = [];
    let score = own(c);
    if (c.runState === 'failed') reasons.push(`stopped at ${clock(c.stateSince)}`);
    else if (c.runState === 'tripped') reasons.push(`tripped at ${clock(c.stateSince)}`);
    if (c.alert !== 'normal' && c.alertSince !== null) reasons.push(`alerting since ${clock(c.alertSince)}`);
    const isInferred = inferred.has(c.id);
    if (isInferred) score = W.own.supply;
    const ex = affected.filter((e) => explains(c, e, isInferred));
    score += W.explains * ex.length;
    if (ex.length) reasons.push(`explains ${ex.length} other affected machine${ex.length > 1 ? 's' : ''}`);
    const o = onset(c);
    const evidence = own(c) > W.own.idleOnly || isInferred;
    if (Number.isFinite(o) && evidence) score += W.earliness * (last > first ? (last - o) / (last - first) : 1);
    if (isInferred) reasons.push(`supplies ${ex.length} stopped machines`);
    // Explained by an earlier abnormal supplier (e.g. a filler hold after the chiller alerted).
    const sup = supplySources(c.id).find((s) => cands.has(s) && cands.get(s) !== c && (onset(cands.get(s)!) <= o || !Number.isFinite(onset(cands.get(s)!))) && (down(c.runState) || idle(c.runState)));
    if (sup) {
      // Its own effects are really the supplier's, so it loses that credit as well.
      score -= W.explainedPenalty + W.explains * ex.length;
      reasons.push(`likely an effect of the ${lower(sup)}`);
    }
    if (idle(c.runState) && c.alert === 'normal') reasons.push(`only ${c.runState}`);
    return { id: c.id, score, reasons };
  });
  ranked.sort((a, b) => b.score - a.score || onset(by[a.id]) - onset(by[b.id]) || pos(a.id) - pos(b.id));

  const root = ranked[0]?.id ?? null;
  return { incident: true, root, ranked, chain: root ? describeChain(root, machines) : '', affected: affected.map((m) => m.id) };
}

/** "Filler stopped, then capper, labeller and packer starved, while the pump blocked and the mixer tank filled." */
export function describeChain(root: MachineId, machines: readonly RcInput[]): string {
  const r = machines.find((m) => m.id === root)!;
  const name = MACHINES[root].short;
  const head = down(r.runState) ? `${name} stopped` : r.alert !== 'normal' ? `${name} alerting` : `${name} ${r.runState}`;
  const others = machines.filter((m) => m.id !== root).sort((a, b) => a.stateSince - b.stateSince || pos(a.id) - pos(b.id));
  const starved = others.filter((m) => m.runState === 'starved').map((m) => lower(m.id));
  const tripped = others.filter((m) => m.runState === 'tripped' || m.runState === 'failed').map((m) => lower(m.id));
  const blocked = others.filter((m) => m.runState === 'blocked' && m.id !== MATERIAL_CHAIN[0]).map((m) => lower(m.id));
  const tankFull = others.some((m) => m.runState === 'blocked' && m.id === MATERIAL_CHAIN[0]);
  const alerting = others.filter((m) => m.runState === 'running' && m.alert !== 'normal').map((m) => lower(m.id));
  const then: string[] = [];
  if (tripped.length) then.push(`${list(tripped)} stopped`);
  if (starved.length) then.push(`${list(starved)} starved`);
  const whilst: string[] = [];
  if (blocked.length) whilst.push(`the ${list(blocked)} blocked`);
  if (tankFull) whilst.push('the mixer tank filled');
  if (alerting.length) whilst.push(`the ${list(alerting)} ${alerting.length > 1 ? 'are' : 'is'} also alerting`);
  if (!then.length && !whilst.length) return `${head}; no other machine affected yet.`;
  let s = head;
  if (then.length) s += `, then ${then.join(' and ')}`;
  if (whilst.length) s += `, while ${list(whilst)}`;
  return `${s}.`;
}
