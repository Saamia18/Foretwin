/** Scenario presets: each restarts the plant at the scenario's key moment. */
import { NAMED_SCENARIOS, type ScenarioName } from '../../sim/scenario';
import { cx } from '../cx';
import { useLiveSim } from '../liveSim';

const SHORT: Record<ScenarioName, string> = {
  healthy: 'Normal baseline',
  'filler-stop': 'Filler stop',
  'capper-jam': 'Capper jam',
  'chiller-failure': 'Chiller failure',
  'conveyor-drive-pitting': 'Conveyor drive pitting',
  'compressor-air-loss': 'Compressor air loss',
};

export function ScenarioBar() {
  const name = useLiveSim((s) => s.name);
  return (
    <div data-tour="scenarios" className="mt-3 border-t border-line pt-3">
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">Scenarios</p>
      <div role="group" aria-label="Scenarios" className="flex flex-wrap gap-1.5">
        {(Object.keys(NAMED_SCENARIOS) as ScenarioName[]).map((n) => (
          <button
            key={n}
            data-demo={`scenario-${n}`}
            type="button"
            aria-pressed={name === n}
            title={NAMED_SCENARIOS[n].label}
            onClick={() => useLiveSim.getState().start(n)}
            className={cx(
              'h-8 rounded-pill border px-3 text-xs font-medium transition duration-200 ease-out hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink',
              name === n ? 'border-ink bg-ink text-panel' : 'border-line bg-panel text-ink hover:border-muted/50',
            )}
          >
            {SHORT[n]}
          </button>
        ))}
      </div>
    </div>
  );
}
