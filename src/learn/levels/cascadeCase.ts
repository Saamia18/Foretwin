/**
 * Level 6, Trace the Cascade. A real seeded compressor air leak: the capper and packer trip on low
 * air while the compressor itself is still running, and the line backs up. The learner names the
 * root cause and picks an action; every outcome is a forward run of the simulator on the same seed.
 * Pure.
 */
import { runSteps } from '../../energy/scenarios';
import { bottlesIn } from '../../lab/cascade';
import type { RcInput } from '../../ml/rootcause';
import { type FactoryStep } from '../../sim/factory';
import { FORWARD, runForward, stateAt } from '../../lab/forward';
import { initFactory, stepFactory, type FactoryState } from '../../sim/factory';
import { MACHINE_IDS } from '../../sim/types';
import { setLineSpeed } from '../../sim/interventions';
import { namedScenario } from '../../sim/scenario';
import type { MachineId, RunState, Scenario } from '../../sim/types';

export const CASE = {
  scenario: 'compressor-air-loss',
  seed: 7,
  /** The case opens this many samples after two or more machines first stop running. */
  lead: 2,
  /** Bottles are counted over this many samples from the moment the case opens (2 h). */
  horizon: 120,
  /** Response time at or beyond this many samples scores 0 for speed. */
  respMax: 60,
  /** The case clock: real seconds per sim sample while the learner decides. */
  secondsPerSample: 2,
} as const;

/** The action carries the most weight: naming the cause and then doing nothing useful does not pass. */
export const POINTS = { rootFirst: 30, rootSecond: 15, action: 50, response: 20, pass: 60 } as const;

export interface Incident {
  seed: number;
  scenario: Scenario;
  /** Sample at which the case opens. */
  t0: number;
  /** Ground truth from the scenario (never shown before the learner answers). */
  root: MachineId;
  /** Each machine's run state at the moment the case opens. */
  board: Record<MachineId, RunState>;
  /** Machines not running normally at t0. */
  affected: MachineId[];
}

export function buildIncident(seed: number = CASE.seed): Incident {
  const scenario = namedScenario(CASE.scenario, seed);
  let st = initFactory(seed, scenario);
  let firstTwo: number | null = null;
  let board = {} as Record<MachineId, RunState>;
  for (let i = 0; i < scenario.length; i++) {
    const s = stepFactory(st, scenario);
    st = s.state;
    board = Object.fromEntries(s.samples.map((x) => [x.machine, x.runState])) as Record<MachineId, RunState>;
    if (firstTwo === null && s.samples.filter((x) => x.runState !== 'running').length >= 2) firstTwo = s.plant.t;
    if (firstTwo !== null && s.plant.t >= firstTwo + CASE.lead - 1) break;
  }
  if (firstTwo === null) throw new Error('No cascade in this run');
  const affected = (Object.keys(board) as MachineId[]).filter((id) => board[id] !== 'running');
  return { seed, scenario, t0: st.t, root: scenario.faults[0]!.machine, board, affected };
}

/** Every step from the start of the run up to the moment the case opens. */
export const incidentSteps = (inc: Incident): FactoryStep[] => runSteps(inc.seed, inc.scenario, inc.t0);

/** Root-cause inputs from run states alone (used for the hint when the ML models are not available). */
export function stateInputs(steps: readonly FactoryStep[]): RcInput[] {
  const since = new Map<MachineId, { state: RunState; t: number }>();
  for (const st of steps) for (const s of st.samples) {
    const cur = since.get(s.machine);
    if (!cur || cur.state !== s.runState) since.set(s.machine, { state: s.runState, t: s.t });
  }
  return MACHINE_IDS.map((id) => ({ id, runState: since.get(id)?.state ?? 'running', alert: 'normal', alertSince: null, stateSince: since.get(id)?.t ?? 0 }));
}

export type CaseAction = { kind: 'repair'; machine: MachineId } | { kind: 'slow' } | { kind: 'carry-on' };
export const caseActionKey = (a: CaseAction) => (a.kind === 'repair' ? `repair-${a.machine}` : a.kind);

/** The actions on offer: repair (stop, then repair) any machine, slow the line, or carry on. */
export function caseActions(ids: readonly MachineId[]): CaseAction[] {
  return [...ids.map((machine): CaseAction => ({ kind: 'repair', machine })), { kind: 'slow' }, { kind: 'carry-on' }];
}

let startCache: { key: string; state: FactoryState } | null = null;
function startState(inc: Incident): FactoryState {
  const key = `${inc.seed}-${inc.t0}`;
  if (startCache?.key !== key) startCache = { key, state: stateAt(inc.seed, inc.scenario, inc.t0) };
  return startCache.state;
}

/** Bottles packed over the horizon when the line carries on for `resp` samples, then the action is taken. */
export function caseBottles(inc: Incident, action: CaseAction, resp: number): number {
  const r = Math.max(0, Math.min(Math.round(resp), CASE.horizon));
  let st = startState(inc), bottles = 0;
  for (let i = 0; i < r; i++) { const s = stepFactory(st, inc.scenario); st = s.state; bottles += bottlesIn(s); }
  const t = st.t, left = CASE.horizon - r;
  if (left <= 0 || action.kind === 'carry-on') return bottles + (left > 0 ? runForward(st, inc.scenario, left, null).bottles : 0);
  if (action.kind === 'slow') return bottles + runForward(st, setLineSpeed(inc.scenario, t, FORWARD.slowFactor), left, null).bottles;
  const sc = { ...inc.scenario, stops: [...inc.scenario.stops, { machine: action.machine, start: t, end: t + FORWARD.maintSamples }] };
  return bottles + runForward(st, sc, left, null, { machine: action.machine, t: t + FORWARD.maintSamples }).bottles;
}

export interface CaseAnswer {
  /** Root-cause guesses until the right one (1 = first try). */
  attempts: number;
  action: CaseAction;
  /** Samples from the case opening to the decision. */
  resp: number;
}

export interface CaseScore {
  root: number;
  action: number;
  response: number;
  total: number;
  passed: boolean;
  bottles: number;
  /** Doing nothing: carry on for the whole horizon. */
  doNothing: number;
  /** The best action's bottles at the same response time. */
  best: number;
  bestAction: CaseAction;
  saved: number;
}

export const rootPoints = (attempts: number) => (attempts === 1 ? POINTS.rootFirst : attempts === 2 ? POINTS.rootSecond : 0);
export const responsePoints = (resp: number) => POINTS.response * Math.max(0, 1 - resp / CASE.respMax);

export function scoreCase(inc: Incident, ans: CaseAnswer, ids: readonly MachineId[]): CaseScore {
  const bottles = caseBottles(inc, ans.action, ans.resp);
  const doNothing = caseBottles(inc, { kind: 'carry-on' }, 0);
  let best = -Infinity, bestAction: CaseAction = { kind: 'carry-on' };
  for (const a of caseActions(ids)) { const b = caseBottles(inc, a, ans.resp); if (b > best) { best = b; bestAction = a; } }
  const gain = best - doNothing;
  const action = gain > 0 ? POINTS.action * Math.min(1, Math.max(0, (bottles - doNothing) / gain)) : POINTS.action;
  const root = rootPoints(ans.attempts), response = responsePoints(ans.resp);
  const total = root + action + response;
  return { root, action, response, total, passed: total >= POINTS.pass, bottles, doNothing, best, bestAction, saved: bottles - doNothing };
}
