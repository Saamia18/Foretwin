/** The nine machines grouped by zone: status, run state and an output sparkline. Click to select and fly. */
import { MACHINES } from '../../sim/config';
import { MACHINE_IDS, ZONES, type MachineId, type Zone } from '../../sim/types';
import { useSceneStore } from '../../three/sceneStore';
import { Card } from '../components/Card';
import { StatusBadge } from '../components/StatusBadge';
import { STATUS } from '../components/status';
import { RUN_STATE_WORD } from '../live/labels';
import { cx } from '../cx';
import { useLiveSim } from '../liveSim';
import { RingChart } from './RingChart';
import { RunStatePill } from './RunStatePill';

const ZONE_TITLE: Record<Zone, string> = { preparation: 'Preparation', line: 'Line', utilities: 'Conveying and utilities' };
const UNIT: readonly [number, number] = [0, 1.05];

function Row({ id }: { id: MachineId }) {
  const m = useLiveSim((s) => s.scene.machines[id]);
  const selected = useSceneStore((s) => s.selected === id);
  const stale = !useLiveSim((s) => s.linkUp);
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`${id} ${MACHINES[id].name}: ${RUN_STATE_WORD[m.runState]}, ${STATUS[m.status].label}. Show detail and fly the camera here.`}
        onClick={() => useSceneStore.getState().select(id, { fly: true })}
        className={cx(
          'grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-[10px] border px-3 py-1.5 sm:grid-cols-[minmax(0,1fr)_64px_auto] text-left transition duration-200 ease-out hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink',
          selected ? 'border-ink/60 bg-panel shadow-soft' : 'border-line bg-inset hover:border-muted/50',
          stale && 'opacity-70',
        )}
      >
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span className="num text-sm font-medium text-ink">{id}</span>
          <span className="truncate text-sm text-ink">{MACHINES[id].name}</span>
        </span>
        <RingChart machine={id} series="throughput" color="trace-vib" height={22} domain={UNIT} fill label={`${id} output, last 60 samples`} className="max-sm:order-last max-sm:col-span-2" />
        <span className="flex w-[118px] items-center justify-end gap-1.5">
          <RunStatePill state={m.runState} />
          <StatusBadge level={m.status} size="sm" iconOnly />
        </span>
      </button>
    </li>
  );
}

export function MachineList() {
  return (
    <Card data-tour="machines" title="Machines" eyebrow="Select one for detail">
      <div className="flex flex-col gap-3">
        {ZONES.map((z) => (
          <section key={z} aria-labelledby={`zone-${z}`}>
            <h4 id={`zone-${z}`} className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted">{ZONE_TITLE[z]}</h4>
            <ul className="flex flex-col gap-1.5">
              {MACHINE_IDS.filter((id) => MACHINES[id].zone === z).map((id) => (
                <Row key={id} id={id} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">Sparkline: output (throughput, 0 to rated) over the last 60 samples.</p>
    </Card>
  );
}
