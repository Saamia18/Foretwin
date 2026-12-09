import type { FactoryStep } from '../../sim/factory';

/**
 * Telemetry export: what the twin received over the data link, one row per machine per sample.
 * Only sensor readings and observable run state; never the simulator's ground truth.
 * Every row carries simulated = true so an exported file can never pass as real plant data.
 */
export const TELEMETRY_COLUMNS = [
  'simulated', 'scenario', 'seed', 't', 'machine', 'temp_c', 'vib_mm_s', 'press_bar', 'energy_kw', 'load', 'run_state', 'throughput',
] as const;

export interface TelemetryRow {
  simulated: true;
  scenario: string;
  seed: number;
  t: number;
  machine: string;
  temp_c: number | null;
  vib_mm_s: number | null;
  press_bar: number | null;
  energy_kw: number | null;
  load: number;
  run_state: string;
  throughput: number;
}

const num = (v: number, dp: number): number | null => (Number.isFinite(v) ? Number(v.toFixed(dp)) : null);

export function telemetryRows(steps: readonly FactoryStep[], scenario: string, seed: number): TelemetryRow[] {
  const rows: TelemetryRow[] = [];
  for (const step of steps) {
    for (const s of step.samples) {
      rows.push({
        simulated: true, scenario, seed, t: s.t, machine: s.machine,
        temp_c: num(s.temp, 3), vib_mm_s: num(s.vib, 4), press_bar: num(s.press, 4), energy_kw: num(s.energy, 3),
        load: num(s.load, 4) ?? 0, run_state: s.runState, throughput: num(s.throughput, 4) ?? 0,
      });
    }
  }
  return rows;
}

/** CSV with a header row; missing readings (sensor dropout) are empty cells. */
export function telemetryCsv(rows: readonly TelemetryRow[]): string {
  const lines = [TELEMETRY_COLUMNS.join(',')];
  for (const r of rows) lines.push(TELEMETRY_COLUMNS.map((c) => (r[c] === null ? '' : String(r[c]))).join(','));
  return lines.join('\n') + '\n';
}

export function telemetryJson(rows: readonly TelemetryRow[], scenario: string, seed: number): string {
  return JSON.stringify({
    simulated: true,
    note: 'Simulated data from the Foretwin simulator. Not real plant data.',
    scenario, seed, sample_period: '1 sim-minute', rows,
  }, null, 2);
}

export function telemetryFileName(scenario: string, t0: number, t1: number, ext: 'csv' | 'json'): string {
  return `foretwin-simulated-${scenario}-t${t0}-${t1}.${ext}`;
}
