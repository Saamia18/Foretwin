/**
 * Pure helpers for the SKAB external check (scripts/gen-skab.ts). SKAB: Skoltech Anomaly Benchmark,
 * a laboratory water-pump testbed (Katser and Kozitsin 2020, doi:10.34740/KAGGLE/DSV/1693952, GPL v3.0).
 * Rows are kept at their recorded ~1 s spacing (no resampling). Windows of WINDOW samples, stride
 * STRIDE, with channelStats and correlation from src/ml/features.ts, the same code as the simulator.
 */
import { channelStats, correlation, STATS, WINDOW, windowEnds } from '../../src/ml/features';

/** SKAB column -> Foretwin channel role. All are sensors per the SKAB README; label columns are never features. */
export const SKAB_CHANNELS = [
  { column: 'Accelerometer1RMS', name: 'vib_acc1', role: 'vibration' },
  { column: 'Accelerometer2RMS', name: 'vib_acc2', role: 'vibration' },
  { column: 'Temperature', name: 'temp_motor', role: 'temperature' },
  { column: 'Thermocouple', name: 'temp_fluid', role: 'temperature' },
  { column: 'Pressure', name: 'pressure', role: 'pressure' },
  { column: 'Current', name: 'energy_current', role: 'energy' },
  { column: 'Voltage', name: 'energy_voltage', role: 'energy' },
  { column: 'Volume Flow RateRMS', name: 'flow_rate', role: 'flow' },
] as const;
export const LABEL_COLUMNS = ['anomaly', 'changepoint'] as const;

/** Temperature-vibration correlation, as in the main model: motor body temperature vs accelerometer 1. */
const CORR = { a: SKAB_CHANNELS.findIndex((c) => c.column === 'Temperature'), b: SKAB_CHANNELS.findIndex((c) => c.column === 'Accelerometer1RMS') };

export const SKAB_FEATURE_NAMES: readonly string[] = [...SKAB_CHANNELS.flatMap((c) => STATS.map((s) => `${c.name}_${s}`)), 'temp_vib_corr'];

/** Anomaly descriptions, worded as in the SKAB data README (data/README.md). */
export const FOLDER_DESCRIPTIONS: Record<string, string> = {
  valve1: 'Closing the valve at the flow inlet to the pump.',
  valve2: 'Closing the valve at the outlet of the flow from the pump.',
};
export const OTHER_DESCRIPTIONS: Record<string, string> = {
  '1': 'Simulation of fluid leaks and fluid additions', '2': 'Simulation of fluid leaks and fluid additions',
  '3': 'Simulation of fluid leaks and fluid additions', '4': 'Simulation of fluid leaks and fluid additions',
  '5': 'Sharply behavior of rotor imbalance', '6': 'Linear behavior of rotor imbalance',
  '7': 'Step behavior of rotor imbalance', '8': 'Dirac delta function behavior of rotor imbalance',
  '9': 'Exponential behavior of rotor imbalance', '10': 'The slow increase in the amount of water in the circuit',
  '11': 'The sudden increase in the amount of water in the circuit', '12': 'Draining water from the tank until cavitation',
  '13': 'Two-phase flow supply to the pump inlet (cavitation)', '14': 'Water supply of increased temperature',
};
export function describe(folder: string, name: string): string {
  return folder === 'other' ? OTHER_DESCRIPTIONS[name] ?? '' : FOLDER_DESCRIPTIONS[folder] ?? '';
}

export interface SkabFile { folder: string; name: string }
export type Split = 'train' | 'validation' | 'test';

/** Experiment files sorted by folder, then numeric file name. */
export function orderFiles<T extends SkabFile>(files: readonly T[]): T[] {
  return [...files].sort((a, b) => (a.folder < b.folder ? -1 : a.folder > b.folder ? 1 : Number(a.name) - Number(b.name)));
}

/** Deterministic split by position in orderFiles: index mod 4 = 3 test, = 2 validation, else train. */
export function splitOf(index: number): Split {
  const r = index % 4;
  return r === 3 ? 'test' : r === 2 ? 'validation' : 'train';
}

export interface ParsedCsv { seconds: number[]; values: number[][]; anomaly: number[] | null; skipped: number }

/** Parse one SKAB CSV (semicolon separated). Throws if a sensor column is missing. */
export function parseSkab(text: string, parseSeconds: (ts: string) => number): ParsedCsv {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  const header = lines[0]!.split(';');
  const ts = header.indexOf('datetime');
  const cols = SKAB_CHANNELS.map((c) => header.indexOf(c.column));
  const an = header.indexOf('anomaly');
  if (ts < 0 || cols.some((i) => i < 0)) throw new Error(`Unexpected SKAB header: ${lines[0]}`);
  const out: ParsedCsv = { seconds: [], values: [], anomaly: an < 0 ? null : [], skipped: 0 };
  for (const line of lines.slice(1)) {
    const p = line.split(';');
    const v = cols.map((i) => Number(p[i]));
    const s = parseSeconds(p[ts]!);
    const a = an < 0 ? 0 : Number(p[an]);
    if (!Number.isFinite(s) || v.some((x) => !Number.isFinite(x)) || !Number.isFinite(a)) {
      out.skipped++;
      continue;
    }
    out.seconds.push(s);
    out.values.push(v);
    out.anomaly?.push(a);
  }
  return out;
}

/** Index of the first labelled anomaly row, or -1. */
export function firstAnomaly(anomaly: readonly number[] | null): number {
  return anomaly ? anomaly.findIndex((a) => a >= 0.5) : -1;
}

export interface SkabWindow { end: number; label: number; preAnomaly: boolean; features: number[] }

/**
 * Windows over the rows of one file. label = anomaly flag of the window's last row; preAnomaly = the
 * whole window lies before the first labelled anomaly (always true for a file without anomalies).
 */
export function skabWindows(values: readonly number[][], anomaly: readonly number[] | null): SkabWindow[] {
  const first = firstAnomaly(anomaly);
  return windowEnds(values.length).map((end) => {
    const rows = values.slice(end - WINDOW + 1, end + 1);
    const features: number[] = [];
    SKAB_CHANNELS.forEach((_, c) => {
      const st = channelStats(rows.map((r) => r[c]!));
      for (const s of STATS) features.push(st[s]);
    });
    features.push(correlation(rows.map((r) => r[CORR.a]!), rows.map((r) => r[CORR.b]!)));
    return { end, label: anomaly && anomaly[end]! >= 0.5 ? 1 : 0, preAnomaly: first < 0 || end < first, features };
  });
}
