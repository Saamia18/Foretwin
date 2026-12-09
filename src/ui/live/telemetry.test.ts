import { describe, expect, it } from 'vitest';
import { createCore, tickCore } from '../liveCore';
import { TELEMETRY_COLUMNS, telemetryCsv, telemetryFileName, telemetryJson, telemetryRows } from './telemetry';

describe('telemetry export', () => {
  const core = createCore('healthy', 7);
  const steps = core.warm.slice(-5);
  const rows = telemetryRows(steps, core.name, core.seed);

  it('has one row per machine per sample, each marked simulated', () => {
    expect(rows).toHaveLength(5 * 9);
    expect(rows.every((r) => r.simulated === true)).toBe(true);
    expect(rows[0]!.machine).toBe('M1');
  });

  it('carries no ground truth', () => {
    const keys = Object.keys(rows[0]!);
    for (const k of ['state', 'faultType', 'fault_type', 'ttf', 'health', 'cause']) expect(keys).not.toContain(k);
  });

  it('writes CSV with the simulated column on every line and empty cells for missing readings', () => {
    const withGap = [{ ...rows[0]!, temp_c: null }];
    const csv = telemetryCsv(withGap).trim().split('\n');
    expect(csv[0]).toBe(TELEMETRY_COLUMNS.join(','));
    expect(csv[1]!.startsWith('true,healthy,7,')).toBe(true);
    expect(csv[1]!.split(',')[5]).toBe('');
    expect(telemetryCsv(rows).trim().split('\n').slice(1).every((l) => l.startsWith('true,'))).toBe(true);
  });

  it('writes JSON with a top-level simulated flag', () => {
    const j = JSON.parse(telemetryJson(rows, core.name, core.seed));
    expect(j.simulated).toBe(true);
    expect(j.rows).toHaveLength(45);
    expect(telemetryFileName('healthy', 1, 5, 'csv')).toBe('foretwin-simulated-healthy-t1-5.csv');
  });

  it('keeps working after the core ticks', () => {
    const steps2: typeof steps = [];
    tickCore(core, 3000, (s) => steps2.push(s));
    expect(telemetryRows(steps2, core.name, core.seed).length).toBe(steps2.length * 9);
  });
});
