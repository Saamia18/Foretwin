/** Selected machine: vibration gauge, live tiles, 60-sample strip charts with the fixed limits, and actions. */
import { CHANNEL_SPECS, MACHINES, type Channel } from '../../sim/config';
import { useSceneStore } from '../../three/sceneStore';
import { Card } from '../components/Card';
import { StatusBadge } from '../components/StatusBadge';
import type { TraceColor } from '../components/Sparkline';
import { cx } from '../cx';
import { reason } from '../live/events';
import { faultLabel } from '../live/labels';
import { useLiveSim } from '../liveSim';
import { MachineActions } from './MachineActions';
import { RingChart } from './RingChart';
import { RunStatePill } from './RunStatePill';
import { StaleNote } from './StaleNote';
import { AlertPanel } from './AlertPanel';
import { Toggle } from '../components/Toggle';
import { VibGauge } from './VibGauge';

const CH: Record<Channel, { label: string; unit: string; color: TraceColor; digits: number; low?: boolean }> = {
  temp: { label: 'Temperature', unit: '°C', color: 'trace-temp', digits: 1 },
  vib: { label: 'Vibration', unit: 'mm/s', color: 'trace-vib', digits: 2 },
  press: { label: 'Pressure', unit: 'bar', color: 'trace-pres', digits: 2, low: true },
  energy: { label: 'Power', unit: 'kW', color: 'trace-energy', digits: 2 },
};
const TILES: Channel[] = ['temp', 'press', 'energy'];
const CHARTS: Channel[] = ['temp', 'vib', 'press', 'energy'];

const show = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d) : '--');

export function MachineDetail() {
  const id = useSceneStore((s) => s.selected);
  const snap = useLiveSim((s) => s.snap);
  const status = useLiveSim((s) => s.scene.machines[id].status);
  const stale = !useLiveSim((s) => s.linkUp);
  const s = snap.byMachine[id];
  const spec = CHANNEL_SPECS[id];
  const own = s.faultType && s.faultType !== 'induced' ? s.faultType : '';
  const why = s.runState === 'running' ? '' : reason(s, snap.byMachine);
  const showTruth = useLiveSim((st) => st.showTruth);
  const setShowTruth = useLiveSim((st) => st.setShowTruth);

  return (
    <Card
      title={`${id} ${MACHINES[id].name}`}
      eyebrow="Selected machine"
      action={<StatusBadge level={status} size="sm" />}
      aria-live="off"
    >
      <div className="-mt-1 mb-3 flex flex-wrap items-center gap-2 text-sm">
        <RunStatePill state={s.runState} />
        <StaleNote />
      </div>
      <AlertPanel id={id} />
      <div className="mt-3 rounded-[10px] border border-dashed border-line px-3 py-2">
        <Toggle label="Show simulator ground truth" checked={showTruth} onChange={setShowTruth} className="gap-3" />
        {showTruth && (
          <p className="mt-2 text-xs text-muted">
            {own ? <>Simulated fault: <span className="text-ink">{faultLabel(own)}</span>. </> : 'No simulated fault on this machine. '}
            {why && <>Why it is {s.runState}: <span className="text-ink">{why}</span>.</>}
            <span className="block">The models never see this.</span>
          </p>
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-center gap-3">
        <VibGauge value={s.vib} spec={spec.vib} stale={stale} />
        <div className="flex flex-col gap-2">
          {TILES.map((c) => (
            <div key={c} className="rounded-[10px] border border-line bg-inset px-3 py-2">
              <p className="text-xs text-muted">{CH[c].label}</p>
              <p className={cx('num text-lg leading-tight', stale ? 'text-muted' : 'text-ink')}>
                {show(s[c], CH[c].digits)}
                <span className="ml-1 text-xs text-muted">{CH[c].unit}</span>
              </p>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">{MACHINES[id].press.what.charAt(0).toUpperCase() + MACHINES[id].press.what.slice(1)}; temperature at the {MACHINES[id].temp.what}.</p>
      <div className="mt-4 flex flex-col gap-3">
        {CHARTS.map((c) => (
          <div key={c}>
            <div className="mb-1 flex items-baseline justify-between text-xs">
              <span className="text-muted">{CH[c].label} ({CH[c].unit}), last 60 samples</span>
              <span className={cx('num', stale ? 'text-muted' : 'text-ink')}>{show(s[c], CH[c].digits)}</span>
            </div>
            <RingChart
              machine={id}
              series={c}
              color={CH[c].color}
              height={52}
              threshold={{ value: spec[c].limit, label: `${CH[c].low ? 'low limit' : 'limit'} ${spec[c].limit.toFixed(CH[c].digits)}` }}
              label={`${CH[c].label} of ${id}, last 60 samples, with the fixed alarm limit`}
              className="rounded-md bg-inset"
            />
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">Dashed line: fixed baseline alarm limit (illustrative). Gaps mean missing data.</p>
      <div className="mt-4 border-t border-line pt-4">
        <h4 className="mb-2 text-sm font-medium text-ink">Try it: break this machine</h4>
        <MachineActions key={id} id={id} />
      </div>
    </Card>
  );
}
