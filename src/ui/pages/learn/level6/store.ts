/** Level 6 shared state: the incident, the case clock, root-cause guesses, the hint and the scored action. */
import { create } from 'zustand';
import { buildIncident, CASE, incidentSteps, scoreCase, stateInputs, type CaseAction, type CaseScore, type Incident } from '../../../../learn/levels/cascadeCase';
import type { AlertLevel } from '../../../../ml/alerts';
import { Monitor, observationsOf } from '../../../../ml/monitor';
import { fetchModels } from '../../../../ml/models';
import { rankRootCause, type RcInput, type RcResult } from '../../../../ml/rootcause';
import { MACHINE_IDS, type MachineId } from '../../../../sim/types';
import { simClock } from '../../../live/labels';

let cache: Incident | null = null;
export const incident = () => (cache ??= buildIncident());

interface Level6State {
  /** Real time (ms) the board opened; the case clock runs from here. */
  openedAt: number | null;
  /** ML alert per machine at the moment the case opened; null while loading; 'missing' without models. */
  alerts: Record<MachineId, AlertLevel> | null | 'missing';
  hint: RcResult | null;
  guesses: MachineId[];
  hintShown: boolean;
  action: CaseAction | null;
  resp: number | null;
  score: CaseScore | null;
  open: () => void;
  guess: (m: MachineId) => void;
  showHint: () => void;
  choose: (a: CaseAction) => void;
  submit: (now: number) => void;
  again: () => void;
}

/** Samples elapsed on the case clock. */
export const elapsed = (openedAt: number | null, now: number) =>
  openedAt === null ? 0 : Math.min(CASE.horizon, Math.floor((now - openedAt) / 1000 / CASE.secondsPerSample));

function loadBoard(set: (p: Partial<Level6State>) => void) {
  const inc = incident();
  const steps = incidentSteps(inc);
  void fetchModels(import.meta.env.BASE_URL).then((m) => {
    let inputs: RcInput[];
    if (!m) { inputs = stateInputs(steps); set({ alerts: 'missing' }); }
    else {
      const mon = new Monitor(m);
      for (const st of steps) mon.observe(st.plant.t, observationsOf(st.samples));
      inputs = MACHINE_IDS.map((id) => { const g = mon.get(id); return { id, runState: g.runState, alert: g.alert, alertSince: g.alertSince, stateSince: g.stateSince }; });
      set({ alerts: Object.fromEntries(inputs.map((x) => [x.id, x.alert])) as Record<MachineId, AlertLevel> });
    }
    set({ hint: rankRootCause(inputs, simClock) });
  });
}

export const useLevel6 = create<Level6State>((set, get) => ({
  openedAt: null, alerts: null, hint: null, guesses: [], hintShown: false, action: null, resp: null, score: null,
  open: () => {
    if (get().openedAt === null) set({ openedAt: Date.now() });
    if (get().alerts === null) loadBoard(set);
  },
  guess: (m) => {
    const s = get();
    if (s.guesses.includes(incident().root)) return;
    set({ guesses: [...s.guesses, m] });
  },
  showHint: () => { if (get().guesses.length >= 1) set({ hintShown: true }); },
  choose: (action) => { if (!get().score) set({ action }); },
  submit: (now) => {
    const s = get();
    if (!s.action || s.score) return;
    const resp = elapsed(s.openedAt, now);
    const attempts = s.guesses.indexOf(incident().root) + 1;
    set({ resp, score: scoreCase(incident(), { attempts, action: s.action, resp }, MACHINE_IDS) });
  },
  again: () => set({ openedAt: Date.now(), guesses: [], hintShown: false, action: null, resp: null, score: null }),
}));
