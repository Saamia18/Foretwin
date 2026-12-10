/**
 * Pure helpers for the MetroPT-3 external check (scripts/gen-external.ts): timestamp parsing,
 * sampling-interval histogram, 1-minute resampling and windowed features. Features use
 * channelStats from src/ml/features.ts, the same code as the simulator pipeline.
 */
import { channelStats, STATS, WINDOW, windowEnds } from '../../src/ml/features';

/** MetroPT column -> Foretwin channel role. There is no vibration channel in MetroPT-3. */
export const EXT_CHANNELS = [
  { column: 'Oil_temperature', name: 'temp_oil', role: 'temperature' },
  { column: 'TP2', name: 'pressure_tp2', role: 'pressure' },
  { column: 'TP3', name: 'pressure_tp3', role: 'pressure' },
  { column: 'Reservoirs', name: 'pressure_reservoirs', role: 'pressure' },
  { column: 'Motor_current', name: 'energy_current', role: 'energy' },
] as const;

export const EXT_FEATURE_NAMES: readonly string[] = EXT_CHANNELS.flatMap((c) => STATS.map((s) => `${c.name}_${s}`));

/** Minutes since the Unix epoch for a naive "YYYY-MM-DD HH:MM:SS" timestamp (read as UTC, so no DST shifts). */
export function parseMinute(ts: string): number {
  return Math.floor(Date.parse(ts.replace(' ', 'T') + 'Z') / 60_000);
}

export function parseSeconds(ts: string): number {
  return Date.parse(ts.replace(' ', 'T') + 'Z') / 1000;
}

export function isoMinute(minute: number): string {
  return new Date(minute * 60_000).toISOString().slice(0, 16).replace('T', ' ');
}

/** Accumulates per-minute sums so each minute becomes the mean of the raw samples inside it. */
export class MinuteBinner {
  private sums = new Map<number, number[]>();
  private counts = new Map<number, number>();
  constructor(private readonly nChannels: number) {}

  add(minute: number, values: readonly number[]): void {
    let s = this.sums.get(minute);
    if (!s) {
      s = new Array<number>(this.nChannels).fill(0);
      this.sums.set(minute, s);
      this.counts.set(minute, 0);
    }
    for (let i = 0; i < this.nChannels; i++) s[i]! += values[i]!;
    this.counts.set(minute, this.counts.get(minute)! + 1);
  }

  /** Regular 1-minute grid from the first to the last minute seen; minutes with no samples are NaN. */
  grid(): { start: number; series: number[][]; covered: boolean[] } {
    const keys = [...this.sums.keys()];
    if (keys.length === 0) return { start: 0, series: [], covered: [] };
    const start = keys.reduce((a, b) => Math.min(a, b));
    const end = keys.reduce((a, b) => Math.max(a, b));
    const series: number[][] = [];
    const covered: boolean[] = [];
    for (let m = start; m <= end; m++) {
      const s = this.sums.get(m);
      const n = this.counts.get(m) ?? 0;
      series.push(s ? s.map((v) => v / n) : new Array<number>(this.nChannels).fill(NaN));
      covered.push(!!s);
    }
    return { start, series, covered };
  }
}

/** Median of a histogram of integer values. */
export function histogramMedian(h: Map<number, number>): number | null {
  const entries = [...h.entries()].sort((a, b) => a[0] - b[0]);
  const total = entries.reduce((a, [, c]) => a + c, 0);
  if (total === 0) return null;
  let seen = 0;
  for (const [v, c] of entries) {
    seen += c;
    if (seen * 2 >= total) return v;
  }
  return null;
}

export interface ExtWindow { endMinute: number; coverage: number; features: number[] }

/** Windows of WINDOW minutes, stride STRIDE, over the 1-minute grid; features in EXT_FEATURE_NAMES order. */
export function externalWindows(start: number, series: readonly number[][], covered: readonly boolean[]): ExtWindow[] {
  const out: ExtWindow[] = [];
  for (const end of windowEnds(series.length)) {
    const from = end - WINDOW + 1;
    let coverage = 0;
    for (let i = from; i <= end; i++) if (covered[i]) coverage++;
    if (coverage === 0) continue;
    const features: number[] = [];
    EXT_CHANNELS.forEach((_, c) => {
      const st = channelStats(series.slice(from, end + 1).map((row) => row[c]!));
      for (const s of STATS) features.push(st[s]);
    });
    out.push({ endMinute: start + end, coverage, features });
  }
  return out;
}
