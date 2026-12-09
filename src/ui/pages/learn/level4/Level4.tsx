import { useEffect, type ComponentType } from 'react';
import { Eye, Wrench } from 'lucide-react';
import { useLevelRuns } from '../../../../learn/levelRuns';
import { COST, maintenanceCost, maintenanceScore } from '../../../../learn/levels/predict';
import type { Step } from '../../../../learn/steps';
import { Button } from '../../../components/Button';
import { Slider } from '../../../components/Slider';
import { cx } from '../../../cx';
import { simClock } from '../../../live/labels';
import type { WidgetProps } from '../LevelPage';
import { trend, useLevel4 } from './store';

const W = 100, H = 40;

export function Level4Visual(_: { step: Step | null }) {
  const tr = trend();
  const { channel, tm, revealed, risk } = useLevel4();
  const raw = channel === 'temp' ? tr.temp : tr.press;
  const smooth = channel === 'temp' ? tr.tempSmooth : tr.pressSmooth;
  const limit = channel === 'temp' ? tr.tempLimit : tr.pressLimit;
  const end = revealed ? raw.length - 1 : tr.decideAt;
  const vals = [...raw.slice(0, end + 1), limit].filter(Number.isFinite);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const n = raw.length;
  const x = (i: number) => (i / (n - 1)) * W;
  const y = (v: number) => H - 2 - ((v - lo) / (hi - lo || 1)) * (H - 4);
  const path = (xs: readonly number[], last: number, f: (v: number) => number = y) => {
    let d = '', pen = false;
    for (let i = 0; i <= last; i++) { const v = xs[i]!; if (!Number.isFinite(v)) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(2)},${f(v).toFixed(2)}`; pen = true; }
    return d;
  };
  const riskY = (p: number) => H - 2 - p * (H - 4);
  return (
    <div className="flex h-full flex-col rounded-card border border-line bg-panel p-3">
      <p className="text-xs text-muted">Chiller (M3) {channel === 'temp' ? 'temperature, °C' : 'pressure, bar'} in a real seeded run{revealed ? ', whole run' : `, up to ${simClock(tr.decideAt)}`}.</p>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-2 min-h-0 w-full flex-1" role="img"
        aria-label={`Trend of chiller ${channel === 'temp' ? 'temperature' : 'pressure'} with its fixed alarm limit${revealed ? ', the failure time, your maintenance time and the risk curve' : ''}`}>
        {!revealed && <rect x={x(tr.decideAt)} y={0} width={W - x(tr.decideAt)} height={H} fill="rgb(var(--inset))" />}
        <line x1={0} x2={W} y1={y(limit)} y2={y(limit)} stroke="rgb(var(--crit-ink))" strokeDasharray="3 2" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path d={path(raw, end)} fill="none" stroke="rgb(var(--faint))" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
        <path d={path(smooth, end)} fill="none" stroke={channel === 'temp' ? 'rgb(var(--trace-temp))' : 'rgb(var(--trace-pres))'} strokeWidth={1.8} vectorEffect="non-scaling-stroke" />
        {revealed && Array.isArray(risk) && <path d={path(risk, n - 1, riskY)} fill="none" stroke="rgb(var(--ink))" strokeWidth={1.2} strokeDasharray="1 1.5" vectorEffect="non-scaling-stroke" />}
        <line x1={x(tm)} x2={x(tm)} y1={0} y2={H} stroke="rgb(var(--primary))" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        {revealed && <line x1={x(tr.failureAt)} x2={x(tr.failureAt)} y1={0} y2={H} stroke="rgb(var(--crit))" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
      </svg>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span><span aria-hidden className="mr-1 inline-block h-0.5 w-4 bg-temp align-middle" />15-sample average</span>
        <span><span aria-hidden className="mr-1 inline-block w-4 border-t border-dashed border-crit-ink align-middle" />Fixed alarm limit</span>
        <span><span aria-hidden className="mr-1 inline-block h-3 w-0.5 bg-primary align-middle" />Your maintenance time</span>
        {revealed && <span><span aria-hidden className="mr-1 inline-block h-3 w-0.5 bg-crit align-middle" />Failure (ground truth)</span>}
        {revealed && Array.isArray(risk) && <span><span aria-hidden className="mr-1 inline-block w-4 border-t border-dotted border-ink align-middle" />Risk model, 0 to 100 % (bottom to top)</span>}
        {!revealed && <span>Shaded: not yet known</span>}
      </p>
    </div>
  );
}

function TrendWidget({ n }: WidgetProps) {
  const { channel, setChannel } = useLevel4();
  useEffect(() => { useLevelRuns.getState().reach(n, channel === 'temp' ? 'viewed-temp' : 'viewed-press'); }, [channel, n]);
  const tr = trend();
  return (
    <div className="space-y-2">
      <div role="group" aria-label="Channel" className="inline-flex gap-1 rounded-pill border border-line bg-inset p-1">
        {(['temp', 'press'] as const).map((c) => (
          <button key={c} type="button" aria-pressed={channel === c} onClick={() => setChannel(c)}
            className={cx('rounded-pill px-3 py-1 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink', channel === c ? 'bg-ink text-panel' : 'text-muted hover:text-ink')}>
            {c === 'temp' ? 'Temperature' : 'Pressure'}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">
        Fixed limits: temperature above {tr.tempLimit.toFixed(1)} °C, pressure below {tr.pressLimit.toFixed(2)} bar. {tr.alarmAt === null ? 'By the decision point the fixed alarm has not fired.' : `The fixed temperature alarm fired at ${simClock(tr.alarmAt)}.`}
      </p>
    </div>
  );
}

function DecideWidget({ n }: WidgetProps) {
  const { tm, revealed, risk, setTm, reveal } = useLevel4();
  const tr = trend();
  useEffect(() => { if (revealed) useLevelRuns.getState().reach(n, 'decided'); }, [revealed, n]);
  const out = maintenanceCost(tm, tr.failureAt);
  const best = maintenanceCost(tr.failureAt - 1, tr.failureAt);
  const atTm = Array.isArray(risk) ? risk[tm] : undefined;
  return (
    <div className="space-y-3">
      <Slider label="Maintenance time" value={tm} min={tr.decideAt} max={tr.decideAt + COST.maxAhead} step={5} onChange={setTm} disabled={revealed}
        format={(v) => `${simClock(v)} (in ${((v - tr.decideAt) / 60).toFixed(1)} h)`} />
      <p className="text-xs text-muted">Illustrative cost units, not money: planned stop {COST.plannedStop}, plus {COST.lifePerHour} per hour of useful life given up; unplanned failure {COST.unplannedFailure}.</p>
      {!revealed ? (
        <Button variant="primary" icon={<Wrench aria-hidden className="h-4 w-4" />} onClick={reveal}>Service at {simClock(tm)} and reveal the outcome</Button>
      ) : (
        <div className="space-y-2 rounded-card border border-line bg-panel p-3 text-sm" aria-live="polite">
          <p className="flex items-center gap-1.5 font-medium text-ink"><Eye aria-hidden className="h-4 w-4" />
            The chiller failed at {simClock(tr.failureAt)}, {((tr.failureAt - tr.decideAt) / 60).toFixed(1)} h after the decision point.
          </p>
          <p>
            {out.kind === 'planned'
              ? <>Your planned stop came <span className="num">{out.hoursEarly.toFixed(1)} h</span> before the failure: cost <span className="num">{out.cost.toFixed(0)}</span> units.</>
              : <>You were too late: the chiller failed first, an unplanned stop costing <span className="num">{out.cost}</span> units.</>}
            {' '}Best possible: <span className="num">{best.cost.toFixed(0)}</span> units. Score <span className="num">{Math.round(maintenanceScore(tm, tr.failureAt) * 100)} %</span>.
          </p>
          <p className="text-xs text-muted">
            {risk === null ? 'Computing the risk model\'s curve for this run…'
              : risk === 'missing' ? 'Model not trained yet: run npm run ml to see the risk curve.'
              : `Risk model at your maintenance time: ${atTm !== undefined && Number.isFinite(atTm) ? `${Math.round(atTm * 100)} %` : 'no full window yet'} chance of failure within the next 120 samples.`}
          </p>
        </div>
      )}
    </div>
  );
}

export const WIDGETS_4: Record<string, ComponentType<WidgetProps>> = { trend: TrendWidget, decide: DecideWidget };
