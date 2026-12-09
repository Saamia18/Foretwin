import { describe, expect, it } from 'vitest';
import { loadModelsForTest } from '../../ml/models.testutil';
import { Rng } from '../../sim/rng';
import { buildWindows, CLOUD, isolationCuts, meanPathLength, modelFlags, precisionRecall, ROUND } from './anomalyData';

describe('precision and recall', () => {
  it('counts flags against the ground truth', () => {
    const truth = [true, true, false, false, true];
    const flags = [true, false, true, false, true];
    expect(precisionRecall(flags, truth)).toEqual({ tp: 2, fp: 1, fn: 1, tn: 1, precision: 2 / 3, recall: 2 / 3 });
  });
  it('precision is undefined when nothing is flagged; recall is undefined without anomalies', () => {
    expect(precisionRecall([false, false], [true, false]).precision).toBeNull();
    expect(precisionRecall([false, false], [true, false]).recall).toBe(0);
    expect(precisionRecall([true, false], [false, false]).recall).toBeNull();
    expect(precisionRecall([true, true], [true, true])).toMatchObject({ precision: 1, recall: 1 });
  });
});

describe('random-cut isolation', () => {
  const pts = [[0, 0, 0], [0.1, 0.1, 0.1], [0.12, 0.08, 0.1], [0.09, 0.11, 0.12], [0.11, 0.1, 0.09], [5, 5, 5]];
  it('ends with the target alone and the remaining count shrinking', () => {
    const cuts = isolationCuts(pts, 5, new Rng(1));
    expect(cuts.at(-1)!.remaining).toBe(1);
    for (let i = 1; i < cuts.length; i++) expect(cuts[i]!.remaining).toBeLessThanOrEqual(cuts[i - 1]!.remaining);
  });
  it('isolates an outlier in fewer cuts on average than a point in the dense cluster', () => {
    expect(meanPathLength(pts, 5, 200, 3)).toBeLessThan(meanPathLength(pts, 2, 200, 3));
  });
  it('stops on duplicates instead of looping', () => {
    expect(isolationCuts([[1, 1], [1, 1]], 0, new Rng(2)).length).toBe(0);
  });
});

describe('level 3 windows from the simulator', () => {
  const ws = buildWindows(3, ROUND.items - ROUND.anomalous, ROUND.anomalous);
  it('mixes healthy and degrading windows with ground-truth labels, seeded', () => {
    expect(ws).toHaveLength(ROUND.items);
    expect(ws.filter((w) => w.anomalous)).toHaveLength(ROUND.anomalous);
    expect(buildWindows(3, 20, 10).map((w) => w.xyz)).toEqual(ws.map((w) => w.xyz));
  });
  it('degrading windows sit further from the healthy centre in the cloud features', () => {
    const cloud = buildWindows(5, CLOUD.healthy, CLOUD.anomalous);
    const h = cloud.filter((w) => !w.anomalous);
    const centre = [0, 1, 2].map((d) => h.reduce((a, w) => a + w.xyz[d]!, 0) / h.length);
    const dist = (w: (typeof cloud)[number]) => Math.hypot(...w.xyz.map((v, d) => v - centre[d]!));
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean(cloud.filter((w) => w.anomalous).map(dist))).toBeGreaterThan(mean(h.map(dist)));
  });
  const models = loadModelsForTest();
  it.runIf(models)('the exported model flags windows (its result is shown next to the learner\'s)', () => {
    const flags = modelFlags(ws, models!.anomaly);
    const prf = precisionRecall(flags, ws.map((w) => w.anomalous));
    expect(flags).toHaveLength(ws.length);
    expect(prf.tp).toBeGreaterThan(0);
  });
});
