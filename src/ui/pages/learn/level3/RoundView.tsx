import { ROUND } from '../../../../learn/levels/anomalyData';
import { cx } from '../../../cx';
import { roundData, useLevel3 } from './store';

function line(values: readonly number[], lo: number, hi: number): string {
  return values.map((v, i) => `${(i / (values.length - 1)) * 100},${40 - (((Number.isFinite(v) ? v : lo) - lo) / (hi - lo || 1)) * 36 - 2}`).join(" ");
}

/** The round's stream: the current window's vibration and temperature, then a per-window review. */
export function RoundView() {
  const r = useLevel3((s) => s.round);
  const ws = roundData();
  if (r.phase === 'done') {
    return (
      <div className="flex h-full flex-col justify-center gap-3 rounded-card border border-line bg-panel p-4">
        <h3 className="text-sm font-medium text-ink">Window by window</h3>
        <ol className="grid grid-cols-10 gap-1" aria-label="Ground truth, your flags and the model's flags per window">
          {ws.map((w, i) => {
            const you = r.flags[i], model = r.modelFlags?.[i];
            return (
              <li key={i} className={cx('rounded border p-1 text-center text-[10px] leading-tight', w.anomalous ? 'border-crit bg-crit-tint' : 'border-line bg-inset')}
                aria-label={`Window ${i + 1}: ${w.anomalous ? 'degrading' : 'healthy'}; you ${you ? 'flagged' : 'did not flag'}; model ${model === undefined ? 'unknown' : model ? 'flagged' : 'did not flag'}`}>
                <span className="num block text-muted">{i + 1}</span>
                <span className="block">{you ? 'Y' : '·'}</span>
                <span className="block">{model === undefined ? '' : model ? 'M' : '·'}</span>
              </li>
            );
          })}
        </ol>
        <p className="text-xs text-muted">Red border: degrading (ground truth). Y: you flagged it. M: the model flagged it.</p>
      </div>
    );
  }
  const w = ws[Math.min(r.index, ws.length - 1)]!;
  // One fixed scale for every window in the round, so a level shift is visible from window to window.
  const finite = ws.flatMap((x) => [...x.vib, ...x.temp]).filter(Number.isFinite);
  const lo = Math.min(...finite), hi = Math.max(...finite);
  return (
    <div className="flex h-full flex-col rounded-card border border-line bg-panel p-4">
      <p className="text-xs text-muted">{r.phase === 'running' ? `Window ${r.index + 1} of ${ROUND.items}` : 'Each window: 60 samples of the labeller, divided by its nominal values (1 = nominal), same scale for every window'}</p>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="mt-2 min-h-0 w-full flex-1" role="img" aria-label="Vibration and temperature over the current window">
        <polyline points={line(w.vib, lo, hi)} fill="none" stroke="#4F6D7A" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
        <polyline points={line(w.temp, lo, hi)} fill="none" stroke="#C8643B" strokeWidth="0.6" strokeDasharray="2 1" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="mt-2 flex gap-4 text-xs text-muted">
        <span><span aria-hidden className="mr-1 inline-block h-0.5 w-4 bg-vib align-middle" />Vibration (solid)</span>
        <span><span aria-hidden className="mr-1 inline-block h-0.5 w-4 bg-temp align-middle" />Temperature (dashed)</span>
      </p>
    </div>
  );
}
