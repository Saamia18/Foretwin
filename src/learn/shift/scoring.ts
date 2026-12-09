/**
 * Shift Manager scoring. Pure: takes what happened in the shift and returns the score and grade.
 * Weights favour responding to faults and keeping output up; energy per bottle matters less;
 * every unnecessary stop costs points.
 */

export interface FaultOutcome {
  /** Sample when the problem became visible: the first model Warning on the machine, or its failure. */
  visibleAt: number | null;
  /** Sample of the first corrective action (maintenance or stop) on that machine; null if none. */
  actedAt: number | null;
}

export interface ShiftTotals {
  bottles: number;
  energyKwh: number;
  /** The same seeded shift run with no faults and no actions. */
  refBottles: number;
  refEnergyKwh: number;
  faults: readonly FaultOutcome[];
  unnecessaryStops: number;
}

export const SCORING = {
  weights: { output: 0.4, energy: 0.15, response: 0.45 },
  /** A response this many samples after the problem became visible earns nothing for that fault. */
  responseZero: 60,
  stopPenalty: 10,
} as const;

export type Grade = 'A' | 'B' | 'C' | 'D';
export const GRADES: readonly { grade: Grade; min: number; word: string }[] = [
  { grade: 'A', min: 85, word: 'Excellent' },
  { grade: 'B', min: 70, word: 'Good' },
  { grade: 'C', min: 55, word: 'Satisfactory' },
  { grade: 'D', min: 0, word: 'Needs practice' },
];

export interface ShiftScore {
  /** 0 to 100. */
  total: number;
  grade: Grade;
  word: string;
  passed: boolean;
  parts: { output: number; energy: number; response: number };
  /** Samples from visible to action per fault; null = acted before it was visible (0) or missed. */
  responses: (number | null)[];
  missed: number;
  medianResponse: number | null;
  energyPerBottle: number | null;
  refEnergyPerBottle: number | null;
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** Samples from visible to action: 0 if acted first, null if never acted. */
export function responseTime(f: FaultOutcome): number | null {
  if (f.actedAt === null) return null;
  if (f.visibleAt === null || f.actedAt <= f.visibleAt) return 0;
  return f.actedAt - f.visibleAt;
}

export function median(xs: readonly number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export function gradeFor(total: number): { grade: Grade; word: string } {
  const g = GRADES.find((x) => total >= x.min) ?? GRADES[GRADES.length - 1]!;
  return { grade: g.grade, word: g.word };
}

export function scoreShift(x: ShiftTotals): ShiftScore {
  const output = x.refBottles > 0 ? clamp01(x.bottles / x.refBottles) : 0;
  const epb = x.bottles > 0 ? x.energyKwh / x.bottles : null;
  const ref = x.refBottles > 0 ? x.refEnergyKwh / x.refBottles : null;
  const energy = epb !== null && ref !== null ? clamp01(ref / epb) : 0;
  const responses = x.faults.map(responseTime);
  const perFault = responses.map((r) => (r === null ? 0 : clamp01(1 - r / SCORING.responseZero)));
  const response = perFault.length ? perFault.reduce((a, b) => a + b, 0) / perFault.length : 1;
  const w = SCORING.weights;
  const raw = 100 * (w.output * output + w.energy * energy + w.response * response) - SCORING.stopPenalty * x.unnecessaryStops;
  const total = Math.round(Math.min(100, Math.max(0, raw)));
  const g = gradeFor(total);
  return {
    total, ...g, passed: g.grade !== 'D',
    parts: { output, energy, response },
    responses,
    missed: responses.filter((r) => r === null).length,
    medianResponse: median(responses.filter((r): r is number => r !== null)),
    energyPerBottle: epb,
    refEnergyPerBottle: ref,
  };
}
