import { useMemo } from 'react';
import { AlertTriangle, Gauge } from 'lucide-react';
import { ENERGY_RULE, expectedEnergy, type FlagKind } from '../../../energy/analysis';
import { MACHINES, TARIFF } from '../../../sim/config';
import { useSceneStore } from '../../../three/sceneStore';
import { Card } from '../../components/Card';
import { simClock } from '../../live/labels';
import { SeriesChart } from './SeriesChart';
import { useEnergy } from './energyStore';
import { topFlag } from '../../../demo/pageCaptions';

export const rupees = (v: number) => `${TARIFF.symbol}${v.toLocaleString('en-IN', { maximumFractionDigits: v < 100 ? 2 : 0 })}`;
export const KIND_WORD: Record<FlagKind, string> = { 'idle-running': 'Idle-running', overload: 'Overload' };

export function MachineEnergyChart() {
  const id = useSceneStore((s) => s.selected);
  const { analysis, at } = useEnergy();
  const b = analysis.baselines[id];
  const { actual, expected, limit, bands } = useMemo(() => {
    const own = analysis.steps.map((st) => st.samples.find((s) => s.machine === id)!);
    return {
      actual: own.map((s) => (s.running ? s.energy : Number.NaN)),
      expected: own.map((s) => (s.running ? expectedEnergy(b, s.load) : Number.NaN)),
      limit: own.map((s) => (s.running ? expectedEnergy(b, s.load) + ENERGY_RULE.zEnergy * b.sigmaE : Number.NaN)),
      bands: analysis.flags.filter((f) => f.machine === id),
    };
  }, [analysis, id, b]);
  return (
    <Card data-demo="energy-chart" padded={false} className="p-4">
      <h2 className="text-sm font-medium text-ink"><span className="num text-muted">{id}</span> {MACHINES[id].name}: power against its healthy baseline</h2>
      <SeriesChart className="mt-2" height={140} marker={at} bands={bands}
        label={`Power of ${MACHINES[id].name} over the run, with its healthy expected power at the same load and the z = ${ENERGY_RULE.zEnergy} line`}
        series={[
          { values: expected, color: 'muted', dash: [4, 3], width: 1.25 },
          { values: limit, color: 'crit-ink', dash: [2, 3], width: 1 },
          { values: actual, color: 'trace-energy' },
        ]} />
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span><span aria-hidden className="mr-1 inline-block h-0.5 w-4 bg-energy align-middle" />Power, kW (solid)</span>
        <span><span aria-hidden className="mr-1 inline-block w-4 border-t border-dashed border-muted align-middle" />Healthy at this load</span>
        <span><span aria-hidden className="mr-1 inline-block w-4 border-t border-dotted border-crit-ink align-middle" />Flag line, z = {ENERGY_RULE.zEnergy}</span>
        <span><span aria-hidden className="mr-1 inline-block h-2.5 w-3 bg-warn/20 align-middle" />Shaded: flagged</span>
      </p>
      <p className="mt-1 text-xs text-faint">
        Baseline fitted from a healthy run of the same seed: {b.a.toFixed(2)} + {b.b.toFixed(2)} × load² kW, spread {b.sigmaE.toFixed(3)} kW. Gaps: machine off.
      </p>
    </Card>
  );
}

export function PlantEnergyChart() {
  const { analysis, at } = useEnergy();
  return (
    <Card padded={false} className="p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-sm font-medium text-ink">Plant total</h2>
        <p className="text-xs text-muted">
          <span className="num text-ink">{analysis.total.kwh.toFixed(0)} kWh</span> over {analysis.steps.length / 60} h ·{' '}
          <span className="num text-ink">{rupees(analysis.total.cost)}</span> at the illustrative tariff
        </p>
      </div>
      <SeriesChart className="mt-2" height={110} marker={at} label="Plant total power over the run, with the healthy run for comparison"
        series={[{ values: analysis.healthyPlant, color: 'muted', dash: [4, 3], width: 1.25 }, { values: analysis.plant, color: 'trace-energy', area: true }]} />
      <p className="mt-2 text-xs text-muted">Solid: this run. Dashed: the healthy run on the same seed.</p>
    </Card>
  );
}

export function FlagsPanel() {
  const { analysis, setAt } = useEnergy();
  const select = useSceneStore((s) => s.select);
  const flags = analysis.flags;
  const kwh = flags.reduce((p, f) => p + f.excessKwh, 0);
  const cost = flags.reduce((p, f) => p + f.cost, 0);
  const top = topFlag(flags);
  return (
    <Card data-tour="energy-flags" data-demo="energy-flags" padded={false} className="p-4">
      <h2 className="text-sm font-medium text-ink">Flags and estimated waste</h2>
      <ul className="mt-2 space-y-1 text-xs text-muted">
        <li><strong className="font-medium text-ink">Idle-running:</strong> load z ≤ {ENERGY_RULE.zLoadLow} and power z ≥ {ENERGY_RULE.zEnergy}.</li>
        <li><strong className="font-medium text-ink">Overload:</strong> load z ≥ {ENERGY_RULE.zLoadHigh} and power z ≥ {ENERGY_RULE.zEnergy}.</li>
        <li>Power z is measured above the machine's healthy power at the same load; load z against its healthy load. Raised after {ENERGY_RULE.persist} samples in a row. High power at a normal load matches neither rule and shows only in the chart.</li>
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-card border border-line bg-inset px-3 py-2"><p className="text-xs text-muted">Excess energy while flagged</p><p className="num text-lg text-ink">{kwh.toFixed(2)} kWh</p></div>
        <div className="rounded-card border border-line bg-inset px-3 py-2"><p className="text-xs text-muted">Cost, illustrative tariff</p><p className="num text-lg text-ink">{rupees(cost)}</p></div>
      </div>
      <p className="mt-1 text-xs text-faint">Illustrative tariff: {rupees(TARIFF.offPeak)} off-peak, {rupees(TARIFF.peak)} from {TARIFF.peakStartHour}:00 to {TARIFF.peakEndHour}:00 per kWh. Not a real price.</p>
      {flags.length === 0 ? <p className="mt-3 text-sm text-muted">No flags in this run.</p> : (
        <ul className="mt-3 space-y-1">
          {flags.map((f, i) => (
            <li key={i}>
              <button type="button" data-demo={f === top ? 'energy-flag-top' : undefined} onClick={() => { select(f.machine); setAt(f.start); }}
                className="flex w-full flex-wrap items-center gap-2 rounded-card border border-line bg-panel px-3 py-1.5 text-left text-sm transition duration-200 ease-out hover:bg-inset focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
                {f.kind === 'overload' ? <Gauge aria-hidden className="h-4 w-4 text-warn-ink" /> : <AlertTriangle aria-hidden className="h-4 w-4 text-warn-ink" />}
                <span className="font-medium text-ink">{KIND_WORD[f.kind]}</span>
                <span className="text-muted"><span className="num">{f.machine}</span> {MACHINES[f.machine].short}</span>
                <span className="num ml-auto text-xs text-muted">{simClock(f.start)} to {simClock(f.end)} · {f.excessKwh.toFixed(2)} kWh · {rupees(f.cost)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
