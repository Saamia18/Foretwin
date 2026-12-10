import { describe, expect, it } from 'vitest';
import { detectFlags } from '../../energy/analysis';
import { runSteps } from '../../energy/scenarios';
import { rankRootCause } from '../../ml/rootcause';
import { MACHINE_IDS } from '../../sim/types';
import { buildIncident, CASE, caseBottles, incidentSteps, POINTS, responsePoints, rootPoints, scoreCase, stateInputs } from './cascadeCase';
import { actionResult, actionsFor, buildCase, pickScore } from './detective';
import { LEVEL_DEFS } from '.';
import { validateLevel } from '../steps';

describe('level 5: energy detective', () => {
  const c = buildCase();
  it('ranks waste with the Energy view detectors, and only the mixer and conveyor drive are flagged', () => {
    expect(c.flags).toEqual(detectFlags(c.steps, c.base));
    expect(c.ranking).toEqual(['M1', 'M8']);
    for (const id of MACHINE_IDS) if (id !== 'M1' && id !== 'M8') expect(c.waste[id]).toBe(0);
  });
  it('analyses only samples before any machine fails, so savings are not stops in disguise', () => {
    expect(c.steps.every((st) => st.samples.every((s) => s.runState !== 'failed'))).toBe(true);
  });
  it('scores picks against the top two, in any order, ignoring duplicates', () => {
    expect(pickScore(['M8', 'M1'], c.ranking)).toBe(2);
    expect(pickScore(['M1', 'M4'], c.ranking)).toBe(1);
    expect(pickScore(['M1', 'M1'], c.ranking)).toBe(1);
    expect(pickScore(['M2', 'M3'], c.ranking)).toBe(0);
  });
  it('matches the quiz: the mixer idle-runs while blocked by the filler stop', () => {
    const idle = c.flags.filter((f) => f.machine === 'M1' && f.kind === 'idle-running');
    expect(idle.length).toBeGreaterThan(0);
    for (const f of idle) for (let t = f.start; t <= f.end; t++) expect(c.steps[t]!.samples.find((s) => s.machine === 'M1')!.runState).toBe('blocked');
  });
  it('reruns each action: repairs and stopping the idle mixer save energy; the delay saves none and costs bottles', () => {
    const res = actionsFor(c).map((a) => actionResult(c, a));
    const by = (k: string) => res.find((r) => `${r.action.kind}-${r.action.machine}` === k)!;
    expect(res.map((r) => `${r.action.kind}-${r.action.machine}`)).toEqual(['repair-M1', 'repair-M8', 'stop-idle-M1', 'delay-M1']);
    for (const k of ['repair-M1', 'repair-M8', 'stop-idle-M1']) { expect(by(k).savedKwh).toBeGreaterThan(0); expect(by(k).savedCost).toBeGreaterThan(0); expect(by(k).bottleDelta).toBeGreaterThanOrEqual(0); }
    expect(by('delay-M1').savedKwh).toBeLessThan(0);
    expect(by('delay-M1').bottleDelta).toBeLessThan(0);
  });
});

describe('level 6: trace the cascade', () => {
  const inc = buildIncident();
  it('opens on a real compressor air leak: capper and packer tripped while the compressor still runs', () => {
    expect(inc.root).toBe('M9');
    expect(inc.board.M5).toBe('tripped');
    expect(inc.board.M7).toBe('tripped');
    expect(inc.board.M9).toBe('running');
    expect(inc.affected.length).toBeGreaterThanOrEqual(2);
  });
  it('matches the quiz: doing nothing packs no bottles over two hours, and repairing the compressor does', () => {
    expect(caseBottles(inc, { kind: 'carry-on' }, 0)).toBe(0);
    expect(caseBottles(inc, { kind: 'repair', machine: 'M9' }, 0)).toBeGreaterThan(0);
    for (const m of MACHINE_IDS) if (m !== 'M9') expect(caseBottles(inc, { kind: 'repair', machine: m }, 0), m).toBe(0);
    expect(caseBottles(inc, { kind: 'slow' }, 0)).toBe(0);
    const failed = runSteps(inc.seed, inc.scenario, inc.t0 + CASE.horizon).slice(inc.t0).some((st) => st.samples.find((s) => s.machine === 'M9')!.runState === 'failed');
    expect(failed).toBe(true);
  });
  it('the hint names the compressor from run states alone', () => {
    expect(rankRootCause(stateInputs(incidentSteps(inc))).root).toBe('M9');
  });
  it('awards root-cause and speed points as documented', () => {
    expect([rootPoints(1), rootPoints(2), rootPoints(3)]).toEqual([POINTS.rootFirst, POINTS.rootSecond, 0]);
    expect(responsePoints(0)).toBe(POINTS.response);
    expect(responsePoints(CASE.respMax / 2)).toBeCloseTo(POINTS.response / 2);
    expect(responsePoints(CASE.respMax + 10)).toBe(0);
  });
  it('scores decision quality from simulator runs: fast correct repair passes, waiting costs bottles, a wrong action fails', () => {
    const fast = scoreCase(inc, { attempts: 1, action: { kind: 'repair', machine: 'M9' }, resp: 5 }, MACHINE_IDS);
    const slow = scoreCase(inc, { attempts: 1, action: { kind: 'repair', machine: 'M9' }, resp: 40 }, MACHINE_IDS);
    const wrong = scoreCase(inc, { attempts: 1, action: { kind: 'repair', machine: 'M5' }, resp: 0 }, MACHINE_IDS);
    expect(fast.bestAction).toEqual({ kind: 'repair', machine: 'M9' });
    expect(fast.action).toBeCloseTo(POINTS.action);
    expect(fast.passed).toBe(true);
    expect(slow.bottles).toBeLessThan(fast.bottles);
    expect(slow.total).toBeLessThan(fast.total);
    expect(wrong.saved).toBe(0);
    expect(wrong.passed).toBe(false);
    expect(fast.total).toBeCloseTo(fast.root + fast.action + fast.response);
  });
});

describe('levels 5 and 6 content', () => {
  it.each([5, 6])('level %i is well formed', (n) => expect(validateLevel(LEVEL_DEFS[n]!)).toEqual([]));
});
