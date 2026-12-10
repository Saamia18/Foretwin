import { useState } from 'react';
import { Square, Wrench, Zap } from 'lucide-react';
import { MACHINES, SIM } from '../../../sim/config';
import { faultMode } from '../../../sim/faultCatalog';
import { hasSeverity, needsRepair, SEVERITY_RANGE } from '../../../sim/interventions';
import { NAMED_SCENARIOS, type ScenarioName } from '../../../sim/scenario';
import { MACHINE_IDS, type FaultType, type MachineId } from '../../../sim/types';
import { useSceneStore } from '../../../three/sceneStore';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Slider } from '../../components/Slider';
import { cx } from '../../cx';
import { faultLabel, simClock } from '../../live/labels';
import { labCore, useLab } from './labStore';

export function LabControls() {
  const { name, paused, speed, t, load, setPaused, setSpeed } = useLab();
  return (
    <Card padded={false} className="p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" className="w-[92px]" onClick={() => setPaused(!paused)}>{paused ? 'Play' : 'Pause'}</Button>
        <div role="group" aria-label="Simulation speed" className="flex h-8 items-center gap-0.5 rounded-pill border border-line bg-inset p-0.5">
          {SIM.speeds.map((v) => (
            <button key={v} type="button" data-demo={`lab-speed-${v}`} aria-pressed={speed === v} onClick={() => setSpeed(v)}
              className={cx('num h-full rounded-pill px-2.5 text-xs font-medium transition duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink', speed === v ? 'bg-ink text-panel' : 'text-muted hover:text-ink')}>
              {v}x
            </button>
          ))}
        </div>
        <p className="ml-auto text-right text-xs text-muted">Sim time<span className="num block text-base text-ink">{simClock(t)}</span></p>
      </div>
      <h2 className="mt-3 border-t border-line pt-3 text-sm font-medium text-ink">Start a scenario</h2>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {(Object.keys(NAMED_SCENARIOS) as ScenarioName[]).map((n) => (
          <button key={n} type="button" aria-pressed={name === n} onClick={() => load(n)}
            className={cx('rounded-pill border px-3 py-1 text-xs transition duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink', name === n ? 'border-ink bg-ink text-panel' : 'border-line bg-panel text-ink hover:bg-inset')}>
            {NAMED_SCENARIOS[n].label}
          </button>
        ))}
      </div>
    </Card>
  );
}

export function BreakPanel() {
  const selected = useSceneStore((s) => s.selected);
  const select = useSceneStore((s) => s.select);
  useLab((s) => s.t);
  useLab((s) => s.roots.length);
  const { breakMachine, repairMachine } = useLab.getState();
  const faults = MACHINES[selected].faults;
  const [fault, setFault] = useState<FaultType>(faults[0]!);
  const [severity, setSeverity] = useState(0.5);
  const valid = faults.includes(fault) ? fault : faults[0]!;
  const core = labCore();
  const repairable = needsRepair(core.state, core.scenario, selected);
  return (
    <Card data-tour="lab-break" data-demo="lab-break" padded={false} className="p-4">
      <h2 className="text-sm font-medium text-ink">Break a machine</h2>
      <p className="mt-1 text-xs text-muted">Pick a machine here or click it in the scene. Only faults that make sense for its type are offered.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm text-ink">
          Machine
          <select value={selected} onChange={(e) => select(e.target.value as MachineId)}
            className="mt-1 block h-9 w-full rounded-pill border border-line bg-panel px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
            {MACHINE_IDS.map((id) => <option key={id} value={id}>{id} {MACHINES[id].name}</option>)}
          </select>
        </label>
        <label className="text-sm text-ink">
          Fault
          <select value={valid} onChange={(e) => setFault(e.target.value as FaultType)}
            className="mt-1 block h-9 w-full rounded-pill border border-line bg-panel px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
            {faults.map((f) => <option key={f} value={f}>{faultLabel(f)} ({faultMode(f)})</option>)}
          </select>
        </label>
      </div>
      {hasSeverity(valid) ? (
        <Slider className="mt-3" label="Starting severity" value={Math.round(severity * 100)} min={SEVERITY_RANGE[0] * 100} max={SEVERITY_RANGE[1] * 100} step={5} unit="%" onChange={(v) => setSeverity(v / 100)} />
      ) : (
        <p className="mt-3 text-xs text-muted">Sudden fault: the machine stops within a few samples.</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="primary" icon={<Zap aria-hidden className="h-4 w-4" />} onClick={() => breakMachine(selected, valid, severity)}>Inject fault</Button>
        <Button data-demo="lab-stop" size="sm" variant="secondary" icon={<Square aria-hidden className="h-4 w-4" />} onClick={() => breakMachine(selected, 'stop', 0)}>Stop now</Button>
        <Button data-demo="lab-repair" size="sm" variant="ghost" disabled={!repairable} icon={<Wrench aria-hidden className="h-4 w-4" />} onClick={() => repairMachine(selected)}>Repair</Button>
      </div>
    </Card>
  );
}
