/** Level 3 shared state: the window cloud, the isolation demo and the flagging round. */
import { create } from 'zustand';
import { buildWindows, CLOUD, isolationCuts, meanPathLength, modelFlags, precisionRecall, ROUND, type Cut, type LabWindow, type Prf } from '../../../../learn/levels/anomalyData';
import { fetchModels, type MlModels } from '../../../../ml/models';
import { Rng } from '../../../../sim/rng';

export type PointClass = 'outlier' | 'dense' | 'between';

let cloudCache: { windows: LabWindow[]; norm: number[][]; cls: PointClass[] } | null = null;
let roundCache: LabWindow[] | null = null;
let modelsP: Promise<MlModels | null> | null = null;

/** Cloud windows, their per-axis normalised coordinates (-1 to 1) and outlier / dense classes by distance rank. */
export function cloudData() {
  if (cloudCache) return cloudCache;
  const windows = buildWindows(5, CLOUD.healthy, CLOUD.anomalous);
  const lo = [0, 1, 2].map((d) => Math.min(...windows.map((w) => w.xyz[d]!)));
  const hi = [0, 1, 2].map((d) => Math.max(...windows.map((w) => w.xyz[d]!)));
  const norm = windows.map((w) => w.xyz.map((v, d) => (hi[d]! - lo[d]! > 1e-12 ? ((v - lo[d]!) / (hi[d]! - lo[d]!)) * 2 - 1 : 0)));
  const med = [0, 1, 2].map((d) => { const s = norm.map((p) => p[d]!).sort((a, b) => a - b); return s[s.length >> 1]!; });
  const dist = norm.map((p) => Math.hypot(...p.map((v, d) => v - med[d]!)));
  const order = dist.map((_, i) => i).sort((a, b) => dist[b]! - dist[a]!);
  const cls: PointClass[] = norm.map(() => 'between');
  order.slice(0, Math.ceil(norm.length * 0.1)).forEach((i) => { cls[i] = 'outlier'; });
  order.slice(Math.floor(norm.length * 0.5)).forEach((i) => { cls[i] = 'dense'; });
  cloudCache = { windows, norm, cls };
  return cloudCache;
}

export function roundData(): LabWindow[] {
  roundCache ??= buildWindows(3, ROUND.items - ROUND.anomalous, ROUND.anomalous);
  return roundCache;
}

interface Level3State {
  angle: number;
  selected: number | null;
  /** Isolation demo: target, all cuts for this trial, how many are shown. */
  target: number | null;
  cuts: Cut[];
  shown: number;
  trial: number;
  isolated: Partial<Record<'outlier' | 'dense', number>>;
  averages: { outlier: number; dense: number } | null;
  round: { phase: 'idle' | 'running' | 'done'; index: number; flags: boolean[]; you: Prf | null; model: Prf | null; modelFlags: boolean[] | null; modelMissing: boolean };
  setAngle: (a: number) => void;
  select: (i: number) => void;
  setTarget: (i: number) => void;
  cut: () => PointClass | null;
  newCuts: () => void;
  startRound: () => void;
  flag: () => void;
  tick: () => void;
}

const freshRound = { phase: 'idle' as const, index: 0, flags: [], you: null, model: null, modelFlags: null, modelMissing: false };

export const useLevel3 = create<Level3State>((set, get) => ({
  angle: 0.6, selected: null, target: null, cuts: [], shown: 0, trial: 0, isolated: {}, averages: null, round: freshRound,
  setAngle: (angle) => set({ angle }),
  select: (selected) => set({ selected }),
  setTarget: (target) => {
    const { norm } = cloudData();
    const trial = get().trial + 1;
    set({ target, selected: target, trial, cuts: isolationCuts(norm, target, new Rng(1000 + trial)), shown: 0 });
  },
  cut: () => {
    const s = get();
    if (s.target === null || s.shown >= s.cuts.length) return null;
    const shown = s.shown + 1;
    set({ shown });
    if (shown < s.cuts.length) return null;
    const cls = cloudData().cls[s.target]!;
    if (cls !== 'between') {
      const isolated = { ...s.isolated, [cls]: shown };
      let averages = s.averages;
      if (isolated.outlier !== undefined && isolated.dense !== undefined && !averages) {
        const { norm } = cloudData();
        const pick = (c: PointClass) => cloudData().cls.findIndex((x) => x === c);
        averages = { outlier: meanPathLength(norm, pick('outlier'), 200, 9), dense: meanPathLength(norm, pick('dense'), 200, 9) };
      }
      set({ isolated, averages });
    }
    return cls;
  },
  newCuts: () => { const t = get().target; if (t !== null) get().setTarget(t); },
  startRound: () => {
    set({ round: { ...freshRound, phase: 'running', flags: Array(ROUND.items).fill(false) } });
    modelsP ??= fetchModels(import.meta.env.BASE_URL);
  },
  flag: () => set((s) => {
    if (s.round.phase !== 'running') return s;
    const flags = [...s.round.flags];
    flags[s.round.index] = !flags[s.round.index];
    return { round: { ...s.round, flags } };
  }),
  tick: () => {
    const r = get().round;
    if (r.phase !== 'running') return;
    if (r.index + 1 < ROUND.items) { set({ round: { ...r, index: r.index + 1 } }); return; }
    const ws = roundData();
    const truth = ws.map((w) => w.anomalous);
    set({ round: { ...r, phase: 'done', you: precisionRecall(r.flags, truth) } });
    void (modelsP ?? Promise.resolve(null)).then((m) => {
      const cur = get().round;
      if (!m) { set({ round: { ...cur, modelMissing: true } }); return; }
      const mf = modelFlags(ws, m.anomaly);
      set({ round: { ...cur, modelFlags: mf, model: precisionRecall(mf, truth) } });
    });
  },
}));
