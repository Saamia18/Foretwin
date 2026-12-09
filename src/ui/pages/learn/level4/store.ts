/** Level 4 shared state: the real run's trend, the chosen maintenance time, the reveal and the risk curve. */
import { create } from 'zustand';
import { buildTrend, COST, PREDICT, type Trend } from '../../../../learn/levels/predict';
import { Monitor, observationsOf } from '../../../../ml/monitor';
import { fetchModels } from '../../../../ml/models';

let cache: Trend | null = null;
export const trend = () => (cache ??= buildTrend());

interface Level4State {
  channel: 'temp' | 'press';
  tm: number;
  revealed: boolean;
  /** Risk model's P(failure within 120 samples) per sample; null while loading; 'missing' without models. */
  risk: number[] | null | 'missing';
  setChannel: (c: 'temp' | 'press') => void;
  setTm: (t: number) => void;
  reveal: () => void;
}

export const useLevel4 = create<Level4State>((set, get) => ({
  channel: 'temp',
  tm: Math.min(trend().decideAt + 60, trend().decideAt + COST.maxAhead),
  revealed: false,
  risk: null,
  setChannel: (channel) => set({ channel }),
  setTm: (tm) => { if (!get().revealed) set({ tm }); },
  reveal: () => {
    set({ revealed: true });
    if (get().risk !== null) return;
    void fetchModels(import.meta.env.BASE_URL).then((m) => {
      if (!m) { set({ risk: 'missing' }); return; }
      const mon = new Monitor(m);
      const risk = trend().steps.map((st) => { mon.observe(st.plant.t, observationsOf(st.samples)); return mon.get(PREDICT.machine).risk; });
      set({ risk });
    });
  },
}));
