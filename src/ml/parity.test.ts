/**
 * Parity: the TypeScript evaluators must reproduce scikit-learn's outputs on the 200 fixture rows that
 * ml/export_models.py writes to ml/out/parity.json, to within 1e-6.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { anomalyScore, averagePathLength, type AnomalyModel } from './anomaly';
import { FEATURE_NAMES } from './features';
import { failureRisk, type RiskModel } from './risk';

const read = <T,>(p: string): T => JSON.parse(readFileSync(join(process.cwd(), p), 'utf8')) as T;
const files = ['ml/out/parity.json', 'public/models/anomaly.json', 'public/models/risk.json'];
const ready = files.every((f) => existsSync(join(process.cwd(), f)));

interface Parity {
  features: string[];
  rows: number[][];
  anomaly_running: number[];
  anomaly_idle: number[];
  risk: number[];
}

describe('averagePathLength', () => {
  it('matches c(n) from Liu, Ting and Zhou (2008)', () => {
    expect(averagePathLength(1)).toBe(0);
    expect(averagePathLength(2)).toBe(1);
    expect(averagePathLength(256)).toBeCloseTo(2 * (Math.log(255) + 0.5772156649015329) - (2 * 255) / 256, 12);
  });
});

describe.skipIf(!ready)('parity with scikit-learn (run npm run ml first)', () => {
  const parity = ready ? read<Parity>(files[0]!) : null;
  const anomaly = ready ? read<AnomalyModel>(files[1]!) : null;
  const risk = ready ? read<RiskModel>(files[2]!) : null;

  it('uses the feature list from features.ts', () => {
    expect(parity!.features).toEqual(FEATURE_NAMES);
    expect(anomaly!.features).toEqual(FEATURE_NAMES);
    expect(risk!.features).toEqual(FEATURE_NAMES);
    expect(parity!.rows).toHaveLength(200);
  });

  it.each(['running', 'idle'] as const)('Isolation Forest scores (%s forest): max |diff| < 1e-6', (regime) => {
    const want = regime === 'running' ? parity!.anomaly_running : parity!.anomaly_idle;
    const diff = Math.max(...parity!.rows.map((r, i) => Math.abs(anomalyScore(anomaly!, r, regime) - want[i]!)));
    expect(diff).toBeLessThan(1e-6);
  });

  it('Random forest probabilities: max |diff| < 1e-6', () => {
    const diff = Math.max(...parity!.rows.map((r, i) => Math.abs(failureRisk(risk!, r) - parity!.risk[i]!)));
    expect(diff).toBeLessThan(1e-6);
  });
});
