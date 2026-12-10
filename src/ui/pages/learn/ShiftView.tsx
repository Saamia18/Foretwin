import { Suspense, lazy, useEffect, useState } from 'react';
import { usePlantAudio, type PlantSource } from '../../../audio/usePlantAudio';
import { Pause, Play, Search, Square, Wrench } from 'lucide-react';
import { hudAlerts } from '../../../learn/shift/briefing';
import { SHIFT } from '../../../learn/shift/engine';
import { MACHINES } from '../../../sim/config';
import { MACHINE_IDS, type MachineId, type RunState } from '../../../sim/types';
import { useSceneStore } from '../../../three/sceneStore';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { StatusBadge } from '../../components/StatusBadge';
import { Toggle } from '../../components/Toggle';
import { cx } from '../../cx';
import { mmss } from '../../live/labels';
import { TwoPane } from '../../shell/TwoPane';
import { RunStatePill } from '../../twin/RunStatePill';
import { shiftRunner, useShift } from './shiftStore';

const FactoryScene = lazy(() => import('../../../three/FactoryScene'));

/** Shift-relative sim time, e.g. "min 42". */
export const shiftMin = (t: number) => `min ${Math.max(0, t - SHIFT.warm)}`;

/** The assessment's own simulator; chimes follow its alert levels. */
const shiftSound = (): PlantSource | null => {
  const s = useShift.getState();
  return s.scene ? { machines: s.scene.machines, levels: s.levels, paused: s.phase !== 'running' } : null;
};

export function ShiftView() {
  usePlantAudio(shiftSound);
  const scene = useShift((s) => s.scene);
  const phase = useShift((s) => s.phase);
  // Switching to a level (or away) pauses the shift; Resume picks it up from the same sample.
  useEffect(() => () => useShift.getState().pause(), []);
  return (
    <TwoPane
      scene={
        <div className="relative h-full">
          {scene ? (
            <Suspense fallback={null}>
              <FactoryScene machines={scene.machines} edges={scene.edges} plant={scene.plant} />
            </Suspense>
          ) : (
            <div className="flex h-full items-center justify-center rounded-card bg-inset/60 text-sm text-muted">{phase === 'loading' ? 'Preparing the shift…' : ''}</div>
          )}
        </div>
      }
    >
      <ShiftHud />
      <CurrentAlerts />
      <MachinesPanel />
      <SelectedMachine />
    </TwoPane>
  );
}

function ShiftHud() {
  const { phase, elapsed, bottles, energyKwh, slow, seed, pause, resume, finish, setSlow } = useShift();
  const left = (SHIFT.samples - elapsed) / SHIFT.samplesPerSecond;
  return (
    <Card padded={false} className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-lg text-ink">Shift Manager assessment</h1>
          <p className="text-xs text-muted">Shift <span className="num">#{seed}</span> · all data is simulated</p>
        </div>
        <p className="text-right text-xs text-muted">Time left<span className="num block text-lg text-ink" aria-live="off">{mmss(Math.max(0, left))}</span></p>
      </div>
      <div role="progressbar" aria-label="Shift progress" aria-valuemin={0} aria-valuemax={SHIFT.samples} aria-valuenow={elapsed} className="mt-3 h-1.5 overflow-hidden rounded-pill bg-inset">
        <div className="h-full bg-ok transition-[width] duration-300 ease-out" style={{ width: `${(100 * elapsed) / SHIFT.samples}%` }} />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <div><dt className="text-xs text-muted">Bottles</dt><dd className="num text-ink">{Math.round(bottles).toLocaleString('en-GB')}</dd></div>
        <div><dt className="text-xs text-muted">Energy</dt><dd className="num text-ink">{energyKwh.toFixed(0)} kWh</dd></div>
        <div><dt className="text-xs text-muted">Sim time</dt><dd className="num text-ink">{shiftMin(elapsed + SHIFT.warm)}</dd></div>
      </dl>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <Toggle label={`Slow the line (${Math.round(SHIFT.slowFactor * 100)} %)`} checked={slow} onChange={setSlow} disabled={phase === 'loading'} />
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="secondary" disabled={phase === 'loading'} onClick={() => (phase === 'paused' ? resume() : pause())}
            icon={phase === 'paused' ? <Play aria-hidden className="h-4 w-4" /> : <Pause aria-hidden className="h-4 w-4" />}>
            {phase === 'paused' ? 'Resume' : 'Pause'}
          </Button>
          <Button size="sm" variant="ghost" disabled={phase === 'loading'} onClick={finish}>End shift</Button>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">Select a machine below or in the scene to <span className="text-ink">Inspect</span>, <span className="text-ink">Schedule maintenance</span> or <span className="text-ink">Stop now</span>.</p>
    </Card>
  );
}

function CurrentAlerts() {
  const scene = useShift((s) => s.scene);
  const levels = useShift((s) => s.levels);
  if (!scene) return null;
  const runStates = Object.fromEntries(MACHINE_IDS.map((id) => [id, scene.machines[id].runState])) as Record<MachineId, RunState>;
  const alerts = hudAlerts(runStates, levels);
  return (
    <Card padded={false} className="p-4" aria-live="polite" data-testid="shift-alerts">
      <h2 className="mb-2 text-sm font-medium text-ink">Current alerts</h2>
      {alerts.length === 0 ? <p className="text-sm text-muted">No alerts: every machine is running normally.</p> : (
        <ul className="space-y-1">
          {alerts.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => useSceneStore.getState().select(a.id)} aria-label={`Select ${a.id} ${MACHINES[a.id].name}`}
                className="flex w-full flex-wrap items-center gap-2 rounded-card px-2 py-1 text-left text-sm hover:bg-inset focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
                <span className="num w-7 text-xs text-muted">{a.id}</span>
                <span className="min-w-0 flex-1 truncate text-ink">{MACHINES[a.id].name}</span>
                {a.runState !== 'running' && <RunStatePill state={a.runState} />}
                {a.level && a.level !== 'normal' && <StatusBadge level={a.level} size="sm" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function MachinesPanel() {
  const scene = useShift((s) => s.scene);
  const levels = useShift((s) => s.levels);
  const selected = useSceneStore((s) => s.selected);
  if (!scene) return null;
  return (
    <Card padded={false} className="p-4">
      <h2 className="mb-2 text-sm font-medium text-ink">Machines</h2>
      {!levels && <p className="mb-2 text-xs text-muted">Model not trained yet: run <code className="num">npm run ml</code>. Alerts are unavailable; run states still show.</p>}
      <ul className="space-y-1">
        {MACHINE_IDS.map((id) => (
          <li key={id}>
            <button type="button" aria-label={`${id} ${MACHINES[id].name}`} aria-pressed={selected === id}
              onClick={() => useSceneStore.getState().select(id)}
              className={cx('flex w-full flex-wrap items-center gap-2 rounded-card border px-2 py-1.5 text-left text-sm transition duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink',
                selected === id ? 'border-ink/40 bg-inset' : 'border-transparent hover:bg-inset')}>
              <span className="num w-7 text-xs text-muted">{id}</span>
              <span className="min-w-0 flex-1 truncate text-ink">{MACHINES[id].name}</span>
              <RunStatePill state={scene.machines[id].runState} />
              {levels && <StatusBadge level={levels[id]} size="sm" />}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function SelectedMachine() {
  const id = useSceneStore((s) => s.selected);
  useShift((s) => s.version);
  const phase = useShift((s) => s.phase);
  const inspected = useShift((s) => s.inspected.includes(id));
  const { inspect, maintain, stop } = useShift.getState();
  const [note, setNote] = useState<string | null>(null);
  const r = shiftRunner();
  if (!r) return null;
  const now = r.state.t;
  const busy = r.busyUntil(id);
  const serviced = r.servicedAt(id);
  const ml = r.ml(id);
  const act = (ok: boolean, what: string) => setNote(ok ? what : 'Already booked for this machine.');
  const live = phase === 'running' || phase === 'paused';
  return (
    <Card padded={false} className="p-4" aria-live="polite">
      <h2 className="text-sm font-medium text-ink"><span className="num text-muted">{id}</span> {MACHINES[id].name}</h2>
      <p className="mt-1 text-xs text-muted">
        {busy !== null ? `Out for maintenance until ${shiftMin(busy)}.` : serviced !== null ? `Serviced at ${shiftMin(serviced)}; alerts can take a while to clear.` : 'In service.'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" disabled={!live} icon={<Search aria-hidden className="h-4 w-4" />} onClick={() => { inspect(id); setNote(null); }}>Inspect</Button>
        <Button size="sm" variant="secondary" disabled={!live || busy !== null} icon={<Wrench aria-hidden className="h-4 w-4" />}
          onClick={() => act(maintain(id), `Maintenance booked: starts in ${SHIFT.maintLead} sim-min, takes ${SHIFT.maintLength}.`)}>Schedule maintenance</Button>
        <Button size="sm" variant="ghost" disabled={!live || busy !== null} icon={<Square aria-hidden className="h-4 w-4" />}
          onClick={() => act(stop(id), `Stopped now for a ${SHIFT.stopLength} sim-min check.`)}>Stop now</Button>
      </div>
      {note && <p className="mt-2 text-xs text-ink">{note}</p>}
      {inspected && (
        <div className="mt-3 rounded-card border border-line bg-inset p-3 text-sm">
          {ml ? (
            <>
              <p className="flex flex-wrap items-center gap-2">
                <StatusBadge level={ml.alert} size="sm" />
                <span className="text-muted">Failure risk</span>
                <span className="num text-ink">{Number.isFinite(ml.risk) ? `${Math.round(ml.risk * 100)} %` : '–'}</span>
                <span className="text-muted">Anomaly</span>
                <span className="num text-ink">{Number.isFinite(ml.ratio) ? `${ml.ratio.toFixed(2)} × threshold` : '–'}</span>
              </p>
              {ml.explanation.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs text-muted">{ml.explanation.slice(0, 3).map((c) => <li key={c.text}>{c.text}</li>)}</ul>
              )}
            </>
          ) : <p className="text-muted">Model output unavailable (model not trained yet).</p>}
          <p className="mt-2 text-xs text-faint">Inspected at {shiftMin(now)}. Advisory only.</p>
        </div>
      )}
    </Card>
  );
}
