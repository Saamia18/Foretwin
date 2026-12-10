import { CalendarClock } from 'lucide-react';
import { DELAY_OPTIONS, DEMAND_WINDOW, type RunSummary } from '../../../energy/schedule';
import { MACHINES } from '../../../sim/config';
import { MACHINE_IDS } from '../../../sim/types';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { simClock } from '../../live/labels';
import { rupees } from './EnergyPanels';
import { useEnergy } from './energyStore';

const sign = (v: number, dp = 1) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(dp)}`;

export function SchedulePanel() {
  const { delays, schedule, setDelay, runSchedule } = useEnergy();
  const rows: { label: string; get: (r: RunSummary) => string; delta?: (a: RunSummary, b: RunSummary) => string }[] = [
    { label: `Peak demand (${DEMAND_WINDOW}-min average)`, get: (r) => `${r.peakKw.toFixed(1)} kW at ${simClock(r.peakAt)}`, delta: (a, b) => `${sign(b.peakKw - a.peakKw)} kW` },
    { label: 'Energy', get: (r) => `${r.kwh.toFixed(0)} kWh`, delta: (a, b) => `${sign(b.kwh - a.kwh, 0)} kWh` },
    { label: 'Cost, illustrative tariff', get: (r) => rupees(r.cost), delta: (a, b) => `${b.cost - a.cost >= 0 ? '+' : '−'}${rupees(Math.abs(b.cost - a.cost))}` },
    { label: 'Bottles packed', get: (r) => Math.round(r.bottles).toLocaleString('en-IN'), delta: (a, b) => sign(b.bottles - a.bottles, 0) },
  ];
  return (
    <Card data-tour="energy-schedule" data-demo="energy-schedule" padded={false} className="p-4">
      <h2 className="text-sm font-medium text-ink">Scheduling what-if</h2>
      <p className="mt-1 text-xs text-muted">Hold chosen machines off at the start of the shift (06:00), then rerun the simulator over the same seed and compare peak demand.</p>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {MACHINE_IDS.map((id) => (
          <label key={id} className="flex items-center justify-between gap-2 rounded-card border border-line bg-inset px-2 py-1 text-xs text-ink">
            <span><span className="num text-muted">{id}</span> {MACHINES[id].short}</span>
            <select value={delays[id] ?? 0} onChange={(e) => setDelay(id, Number(e.target.value))} aria-label={`Start delay for ${MACHINES[id].name}`}
              className="h-7 rounded-pill border border-line bg-panel px-2 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
              {DELAY_OPTIONS.map((d) => <option key={d} value={d}>{d === 0 ? 'on time' : `+${d} min`}</option>)}
            </select>
          </label>
        ))}
      </div>
      <Button data-demo="energy-schedule-run" className="mt-3" size="sm" variant="primary" icon={<CalendarClock aria-hidden className="h-4 w-4" />} onClick={runSchedule}>Rerun with these start times</Button>
      {schedule && (
        <div className="mt-3 overflow-x-auto rounded-card border border-line">
          <table className="w-full min-w-[30rem] text-left text-sm">
            <caption className="sr-only">Original schedule against shifted start times</caption>
            <thead className="bg-inset text-xs uppercase tracking-wide text-muted">
              <tr><th scope="col" className="px-3 py-2 font-medium" /><th scope="col" className="px-3 py-2 font-medium">As planned</th><th scope="col" className="px-3 py-2 font-medium">Shifted</th><th scope="col" className="px-3 py-2 font-medium">Change</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-t border-line">
                  <th scope="row" className="px-3 py-2 font-medium text-ink">{r.label}</th>
                  <td className="num px-3 py-2">{r.get(schedule.base)}</td>
                  <td className="num px-3 py-2">{r.get(schedule.shifted)}</td>
                  <td className="num px-3 py-2">{r.delta?.(schedule.base, schedule.shifted)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {schedule && <p className="mt-2 text-xs text-muted">Both columns are full simulator runs. A machine held off can work harder afterwards to refill its buffers, so a later start does not always lower the peak.</p>}
    </Card>
  );
}
