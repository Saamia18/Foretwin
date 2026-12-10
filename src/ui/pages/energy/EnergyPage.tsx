import { Suspense, lazy, useEffect, useMemo } from 'react';
import { usePlantAudio, type PlantSource } from '../../../audio/usePlantAudio';
import { ENERGY_SCENARIOS, type EnergyScenario } from '../../../energy/scenarios';
import { MACHINES } from '../../../sim/config';
import { MACHINE_IDS } from '../../../sim/types';
import { useSceneStore } from '../../../three/sceneStore';
import { Card } from '../../components/Card';
import { Slider } from '../../components/Slider';
import { cx } from '../../cx';
import { simClock } from '../../live/labels';
import { toSceneData } from '../../liveCore';
import { TwoPane } from '../../shell/TwoPane';
import { FlagsPanel, KIND_WORD, MachineEnergyChart, PlantEnergyChart } from './EnergyPanels';
import { SchedulePanel } from './SchedulePanel';
import { useEnergy } from './energyStore';

const FactoryScene = lazy(() => import('../../../three/FactoryScene'));

/** The replayed minute being viewed: hums only (paused, no chimes). */
const energySound = (): PlantSource | null => {
  const e = useEnergy.getState();
  const step = e.analysis.steps[Math.min(e.at, e.analysis.steps.length - 1)];
  return step ? { machines: toSceneData(step).machines, levels: null, paused: true } : null;
};

export function EnergyPage() {
  usePlantAudio(energySound);
  const { analysis, at, name, load, setAt } = useEnergy();
  const step = analysis.steps[Math.min(at, analysis.steps.length - 1)]!;
  const scene = useMemo(() => toSceneData(step), [step]);
  useEffect(() => () => useSceneStore.getState().closeCard(), []);
  return (
    <TwoPane scene={<Suspense fallback={null}><FactoryScene machines={scene.machines} edges={scene.edges} plant={scene.plant} /></Suspense>}>
      <div>
        <h1 className="text-xl text-ink">Energy</h1>
        <p className="mt-1 text-sm text-muted">Power per machine from the simulator's energy channels, against each machine's healthy baseline. All data is simulated; costs use an illustrative tariff.</p>
      </div>
      <Card data-tour="energy-run" data-demo="energy-run" padded={false} className="p-4">
        <label className="text-sm font-medium text-ink">
          Run to analyse
          <select value={name} onChange={(e) => load(e.target.value as EnergyScenario)}
            className="mt-1 block h-9 w-full rounded-pill border border-line bg-panel px-3 text-sm font-normal focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
            {(Object.keys(ENERGY_SCENARIOS) as EnergyScenario[]).map((k) => <option key={k} value={k}>{ENERGY_SCENARIOS[k].label}</option>)}
          </select>
        </label>
        <Slider className="mt-3" label="Time shown in the scene" value={at} min={0} max={analysis.steps.length - 1} onChange={setAt} format={(v) => simClock(v)} />
      </Card>
      <MachineList />
      <MachineEnergyChart />
      <PlantEnergyChart />
      <FlagsPanel />
      <SchedulePanel />
    </TwoPane>
  );
}

function MachineList() {
  const analysis = useEnergy((s) => s.analysis);
  const selected = useSceneStore((s) => s.selected);
  const select = useSceneStore((s) => s.select);
  const kwh = useMemo(() => Object.fromEntries(MACHINE_IDS.map((id) => [id, analysis.steps.reduce((p, st) => {
    const e = st.samples.find((s) => s.machine === id)!.energy;
    return p + (Number.isFinite(e) ? e / 60 : 0);
  }, 0)])), [analysis]);
  return (
    <Card padded={false} className="p-4">
      <h2 className="mb-2 text-sm font-medium text-ink">Machines</h2>
      <ul className="space-y-1">
        {MACHINE_IDS.map((id) => {
          const flags = analysis.flags.filter((f) => f.machine === id);
          const kinds = [...new Set(flags.map((f) => f.kind))];
          return (
            <li key={id}>
              <button type="button" aria-pressed={selected === id} onClick={() => select(id)}
                className={cx('flex w-full flex-wrap items-center gap-2 rounded-card border px-2 py-1.5 text-left text-sm transition duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink',
                  selected === id ? 'border-ink/40 bg-inset' : 'border-transparent hover:bg-inset')}>
                <span className="num w-7 text-xs text-muted">{id}</span>
                <span className="min-w-0 flex-1 truncate text-ink">{MACHINES[id].name}</span>
                {kinds.map((k) => <span key={k} className="rounded-pill border border-warn bg-warn-tint px-2 text-xs text-warn-ink">{KIND_WORD[k]}</span>)}
                <span className="num w-20 text-right text-xs text-muted">{kwh[id]!.toFixed(1)} kWh</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
