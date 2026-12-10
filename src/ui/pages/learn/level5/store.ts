/** Level 5 shared state: the real run, the machine on view, the learner's picks and the reruns tried. */
import { create } from 'zustand';
import { actionKey, actionResult, buildCase, type ActionResult, type DetectiveCase, type EnergyAction } from '../../../../learn/levels/detective';
import type { MachineId } from '../../../../sim/types';

let cache: DetectiveCase | null = null;
export const detectiveCase = () => (cache ??= buildCase());

interface Level5State {
  machine: MachineId;
  viewed: MachineId[];
  picks: MachineId[];
  /** Hits on the latest check (null before the first check). */
  hits: number | null;
  checks: number;
  /** Hits on the first check, for the record. */
  firstHits: number | null;
  results: Record<string, ActionResult>;
  last: string | null;
  view: (m: MachineId) => void;
  togglePick: (m: MachineId) => void;
  check: (hits: number) => void;
  apply: (a: EnergyAction) => void;
}

export const useLevel5 = create<Level5State>((set, get) => ({
  machine: 'M1', viewed: [], picks: [], hits: null, checks: 0, firstHits: null, results: {}, last: null,
  view: (machine) => set((s) => ({ machine, viewed: s.viewed.includes(machine) ? s.viewed : [...s.viewed, machine] })),
  togglePick: (m) => set((s) => {
    if (s.hits === 2) return {};
    if (s.picks.includes(m)) return { picks: s.picks.filter((x) => x !== m) };
    return { picks: s.picks.length >= 2 ? [s.picks[1]!, m] : [...s.picks, m] };
  }),
  check: (hits) => set((s) => ({ hits, checks: s.checks + 1, firstHits: s.firstHits ?? hits })),
  apply: (a) => {
    const k = actionKey(a);
    if (!get().results[k]) set((s) => ({ results: { ...s.results, [k]: actionResult(detectiveCase(), a) } }));
    set({ last: k });
  },
}));
