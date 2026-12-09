/**
 * Mount with key={id} so the fault choice resets when the machine changes.
 *
 * Break-this-machine controls: stop now, inject a fault valid for this machine type (with a
 * severity slider where it means something) and repair. Used in the scene card and the side panel.
 * These drive the simulator only; alerts and recommendations never control anything.
 */
import { useId, useState } from 'react';
import { Bug, Square, Wrench } from 'lucide-react';
import { FAULT_PROFILES, MACHINES, faultMode } from '../../sim/config';
import { SEVERITY_RANGE, hasSeverity } from '../../sim/interventions';
import type { FaultType, MachineId } from '../../sim/types';
import { Button } from '../components/Button';
import { Slider } from '../components/Slider';
import { cx } from '../cx';
import { faultLabel } from '../live/labels';
import { useLiveSim } from '../liveSim';

const MODE_WORD = { gradual: 'gradual', sudden: 'sudden', episodic: 'transient' } as const;

function hint(type: FaultType): string {
  const mode = faultMode(type);
  if (type === 'shock') return 'A one-off knock. It should not raise an alert.';
  if (type === 'sensor_dropout') return 'Readings go missing for a while. The machine itself is fine.';
  const what = FAULT_PROFILES[type].what;
  return mode === 'sudden' ? `${what}. Stops the machine within seconds.` : `${what}. Builds until the machine fails.`;
}

export function MachineActions({ id, compact = false }: { id: MachineId; compact?: boolean }) {
  const faults = MACHINES[id].faults;
  const [type, setType] = useState<FaultType>(faults[0]!);
  const [severity, setSeverity] = useState(0.5);
  const selectId = useId();
  const runState = useLiveSim((s) => s.snap.byMachine[id].runState);
  const repairable = useLiveSim((s) => s.snap.repairable[id]);
  const sim = useLiveSim.getState();
  const sev = hasSeverity(type);
  const sevLabel = type === 'shock' ? 'Knock strength' : type === 'sensor_dropout' ? 'Dropout length' : 'Starting severity';

  return (
    <div className={cx('flex flex-col', compact ? 'gap-2.5' : 'gap-3')}>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon={<Square aria-hidden className="h-3.5 w-3.5" />} disabled={runState === 'tripped' || runState === 'failed'} onClick={() => sim.stopMachine(id)}>
          Stop now
        </Button>
        <Button size="sm" icon={<Wrench aria-hidden className="h-3.5 w-3.5" />} disabled={!repairable} onClick={() => sim.repairMachine(id)}>
          Repair
        </Button>
      </div>
      <div className="flex flex-col gap-2 rounded-[10px] border border-line bg-inset p-3">
        <label htmlFor={selectId} className="text-sm font-medium text-ink">Fault</label>
        <select
          id={selectId}
          value={type}
          onChange={(e) => setType(e.target.value as FaultType)}
          className="h-9 rounded-pill border border-line bg-panel px-3 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
        >
          {faults.map((f) => (
            <option key={f} value={f}>
              {faultLabel(f)} ({MODE_WORD[faultMode(f)]})
            </option>
          ))}
        </select>
        <p className={cx('text-xs text-muted', compact && 'max-sm:hidden')}>{hint(type)}</p>
        {sev && (
          <Slider
            label={sevLabel}
            value={severity}
            onChange={setSeverity}
            min={SEVERITY_RANGE[0]}
            max={SEVERITY_RANGE[1]}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
          />
        )}
        <Button variant="primary" size="sm" icon={<Bug aria-hidden className="h-3.5 w-3.5" />} onClick={() => sim.injectFault(id, type, severity)} className="self-start">
          Inject fault
        </Button>
      </div>
    </div>
  );
}
