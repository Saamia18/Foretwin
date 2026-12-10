/**
 * Drives one Shift Manager assessment in the browser: the ShiftRunner (non-reactive) advances
 * SHIFT.samplesPerSecond samples per real second; React reads a small published snapshot.
 */
import { create } from 'zustand';
import { SHIFT, ShiftRunner, type ShiftResult } from '../../../learn/shift/engine';
import { useProgress } from '../../../learn/progress';
import { dayKey } from '../../../learn/progressRules';
import { fetchModels, type MlModels } from '../../../ml/models';
import type { AlertLevel } from '../../../ml/alerts';
import { MACHINE_IDS, type MachineId } from '../../../sim/types';
import { toSceneData, type LiveScene } from '../../liveCore';

/** intro: on the trail. briefing: the briefing card before the shift starts. */
export type ShiftPhase = 'intro' | 'briefing' | 'loading' | 'running' | 'paused' | 'done';

interface ShiftState {
  phase: ShiftPhase;
  seed: number;
  elapsed: number;
  bottles: number;
  energyKwh: number;
  slow: boolean;
  scene: LiveScene | null;
  levels: Record<MachineId, AlertLevel> | null;
  /** Machines the learner has inspected (their model detail is shown). */
  inspected: MachineId[];
  result: ShiftResult | null;
  newBadges: string[];
  version: number;
  /** Shows the briefing card; the shift itself starts from its Start button. */
  brief: () => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  finish: () => void;
  exit: () => void;
  inspect: (id: MachineId) => void;
  setSlow: (on: boolean) => void;
  maintain: (id: MachineId) => boolean;
  stop: (id: MachineId) => boolean;
}

let runner: ShiftRunner | null = null;
let timer: number | null = null;
let modelsP: Promise<MlModels | null> | null = null;

/** The live runner for read-only detail (model output for inspected machines, maintenance state). */
export const shiftRunner = () => runner;

/** Assessment seeds sit outside the training (1 to 200) and test (1001 to 1060) ranges. */
function nextSeed(): number {
  return 5001 + (useProgress.getState().progress.assessments.length * 7 + new Date().getDate()) % 400;
}

function levelsOf(r: ShiftRunner): Record<MachineId, AlertLevel> | null {
  if (!r.modelsReady) return null;
  return Object.fromEntries(MACHINE_IDS.map((id) => [id, r.ml(id)!.alert])) as Record<MachineId, AlertLevel>;
}

function publish() {
  if (!runner) return;
  const levels = levelsOf(runner);
  useShift.setState((s) => ({
    elapsed: Math.min(SHIFT.samples, runner!.elapsed), bottles: runner!.bottles, energyKwh: runner!.energyKwh, slow: runner!.slow,
    scene: toSceneData(runner!.last, levels), levels, version: s.version + 1,
  }));
}

function stopTimer() {
  if (timer !== null) window.clearInterval(timer);
  timer = null;
}

function startTimer() {
  stopTimer();
  timer = window.setInterval(() => {
    if (!runner) return;
    runner.step();
    if (runner.done) useShift.getState().finish();
    else publish();
  }, 1000 / SHIFT.samplesPerSecond);
}

function record(res: ShiftResult): string[] {
  const s = res.score;
  return useProgress.getState().recordShift({
    date: dayKey(new Date()), score: s.total, grade: s.grade, missed: s.missed, unnecessaryStops: res.unnecessaryStops,
    outputRatio: s.parts.output, medianResponse: s.medianResponse,
    caughtEarly: res.review.filter((r) => r.mode === 'gradual' && r.repairedAt !== null && r.failedAt === null).length,
  });
}

export const useShift = create<ShiftState>((set, get) => ({
  phase: 'intro', seed: 0, elapsed: 0, bottles: 0, energyKwh: 0, slow: false, scene: null, levels: null,
  inspected: [], result: null, newBadges: [], version: 0,
  brief: () => { stopTimer(); runner = null; set({ phase: 'briefing', scene: null, result: null }); },
  start: () => {
    stopTimer();
    const seed = nextSeed();
    set({ phase: 'loading', seed, result: null, newBadges: [], inspected: [], elapsed: 0 });
    modelsP ??= fetchModels(import.meta.env.BASE_URL);
    void modelsP.then((models) => {
      if (get().phase !== 'loading') return;
      runner = new ShiftRunner(seed, models);
      publish();
      set({ phase: 'running' });
      startTimer();
    });
  },
  pause: () => { if (get().phase === 'running') { stopTimer(); set({ phase: 'paused' }); } },
  resume: () => { if (get().phase === 'paused') { set({ phase: 'running' }); startTimer(); } },
  finish: () => {
    stopTimer();
    if (!runner) return;
    // Ending early plays out the rest of the shift without further actions, so every shift is scored on the same length.
    while (!runner.done) runner.step();
    publish();
    const result = runner.result();
    set({ phase: 'done', result, newBadges: record(result) });
  },
  exit: () => { stopTimer(); runner = null; set({ phase: 'intro', scene: null, result: null }); },
  inspect: (id) => { runner?.inspect(id); set((s) => ({ inspected: s.inspected.includes(id) ? s.inspected : [...s.inspected, id] })); },
  setSlow: (on) => { runner?.setSlow(on); publish(); },
  maintain: (id) => { const ok = runner?.scheduleMaintenance(id) ?? false; publish(); return ok; },
  stop: (id) => { const ok = runner?.stopNow(id) ?? false; publish(); return ok; },
}));
