/** Play / pause, speed, reset, the sim clock and the data-link switch. */
import { Download, Pause, Play, RotateCcw } from 'lucide-react';
import { SIM } from '../../sim/config';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Toggle } from '../components/Toggle';
import { cx } from '../cx';
import { simClock } from '../live/labels';
import { telemetryExport, useLiveSim } from '../liveSim';
import { ScenarioBar } from './ScenarioBar';
import { StaleBadge } from './StaleBadge';

export function SimControls() {
  const paused = useLiveSim((s) => s.paused);
  const speed = useLiveSim((s) => s.speed);
  const t = useLiveSim((s) => s.snap.step.plant.t);
  const linkUp = useLiveSim((s) => s.linkUp);
  const sim = useLiveSim.getState();
  return (
    <Card data-tour="sim-controls" padded={false} className="p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          icon={paused ? <Play aria-hidden className="h-4 w-4" /> : <Pause aria-hidden className="h-4 w-4" />}
          onClick={() => (paused ? sim.resume() : sim.pause())}
          className="w-[92px]"
        >
          {paused ? 'Play' : 'Pause'}
        </Button>
        <div role="group" aria-label="Simulation speed" className="flex h-8 items-center gap-0.5 rounded-pill border border-line bg-inset p-0.5">
          {SIM.speeds.map((v) => (
            <button
              key={v}
              data-demo={`speed-${v}`}
              type="button"
              aria-pressed={speed === v}
              onClick={() => sim.setSpeed(v)}
              className={cx(
                'num h-full rounded-pill px-2.5 text-xs font-medium transition duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink',
                speed === v ? 'bg-ink text-panel' : 'text-muted hover:text-ink',
              )}
            >
              {v}x
            </button>
          ))}
        </div>
        <Button size="sm" variant="ghost" icon={<RotateCcw aria-hidden className="h-4 w-4" />} onClick={() => sim.reset()}>
          Reset
        </Button>
        <p className="ml-auto text-right text-xs leading-tight text-muted">
          Sim time
          <span className={cx('num block text-base text-ink', !linkUp && 'text-muted')}>{simClock(t)}</span>
        </p>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pt-3">
        <Toggle label="Data link" checked={linkUp} onChange={sim.setLink} className="gap-3" />
        <StaleBadge />
        {linkUp && <span className="text-xs text-muted">1 sample = 1 sim-minute</span>}
      </div>
      <div role="group" aria-label="Export telemetry" className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <span className="text-xs text-muted">Export received telemetry (simulated, last 24 sim-hours)</span>
        <div className="ml-auto flex gap-2">
          {(['csv', 'json'] as const).map((f) => (
            <Button key={f} size="sm" variant="ghost" icon={<Download aria-hidden className="h-4 w-4" />} onClick={() => download(telemetryExport(f))} aria-label={`Download telemetry as ${f.toUpperCase()}`}>
              {f.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>
      <ScenarioBar />
    </Card>
  );
}

function download({ name, text, mime }: { name: string; text: string; mime: string }) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
