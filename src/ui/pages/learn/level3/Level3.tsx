import { useEffect, useMemo, type ComponentType } from 'react';
import { Flag, Scissors, Shuffle } from 'lucide-react';
import { useLevelRuns } from '../../../../learn/levelRuns';
import { CLOUD_LABELS, ROUND, type Prf } from '../../../../learn/levels/anomalyData';
import type { Step } from '../../../../learn/steps';
import { Button } from '../../../components/Button';
import { Slider } from '../../../components/Slider';
import type { WidgetProps } from '../LevelPage';
import { CloudView, remainingAfter } from './CloudView';
import { RoundView } from './RoundView';
import { cloudData, useLevel3, type PointClass } from './store';

export function Level3Visual({ step }: { step: Step | null }) {
  const widget = step && 'widget' in step ? step.widget : 'cloud';
  return widget === 'round' ? <RoundView /> : <CloudView isolating={widget === 'isolate'} />;
}

function CloudWidget({ n }: WidgetProps) {
  const { angle, selected, setAngle } = useLevel3();
  useEffect(() => { if (selected !== null) useLevelRuns.getState().reach(n, 'cloud-point'); }, [selected, n]);
  const w = selected !== null ? cloudData().windows[selected] : null;
  return (
    <div className="space-y-3">
      <Slider label="Turn the cloud" value={Math.round((angle * 180) / Math.PI)} min={0} max={360} step={5} unit="°" onChange={(v) => setAngle((v * Math.PI) / 180)} />
      {w ? (
        <dl className="grid grid-cols-3 gap-2 rounded-card border border-line bg-panel p-3 text-xs">
          {CLOUD_LABELS.map((l, d) => <div key={l}><dt className="text-muted">{l}</dt><dd className="num text-ink">{w.xyz[d]!.toFixed(3)}</dd></div>)}
          <div className="col-span-3 text-muted">Simulator ground truth: <span className="text-ink">{w.anomalous ? 'degrading (bearing wear)' : 'healthy'}</span></div>
        </dl>
      ) : <p className="text-xs text-muted">Select a dot in the cloud, or <button type="button" className="underline" onClick={() => useLevel3.getState().select(0)}>select the first window</button>.</p>}
      <p className="text-xs text-faint">Values are divided by the labeller's nominal readings, so 1 means nominal.</p>
    </div>
  );
}

const CLASS_WORD: Record<PointClass, string> = { outlier: 'an outlying window', dense: 'a window from the dense middle', between: 'a window in between' };

function IsolateWidget({ n }: WidgetProps) {
  const { target, cuts, shown, isolated, averages, trial, setTarget, cut, newCuts } = useLevel3();
  const { cls, norm } = cloudData();
  const pick = (c: PointClass) => {
    const idx = cls.map((x, i) => (x === c ? i : -1)).filter((i) => i >= 0);
    setTarget(idx[trial % idx.length]!);
  };
  const left = target === null ? norm.length : remainingAfter(norm, target, cuts.slice(0, shown)).length;
  const done = target !== null && shown >= cuts.length;
  useEffect(() => {
    const { reach } = useLevelRuns.getState();
    if (isolated.outlier !== undefined) reach(n, 'isolated-outlier');
    if (isolated.dense !== undefined) reach(n, 'isolated-dense');
  }, [isolated, n]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => pick('outlier')}>Pick an outlying window</Button>
        <Button size="sm" variant="secondary" onClick={() => pick('dense')}>Pick one from the middle</Button>
      </div>
      {target !== null && (
        <div className="rounded-card border border-line bg-panel p-3 text-sm" aria-live="polite">
          <p className="text-xs text-muted">Target: {CLASS_WORD[cls[target]!]}.</p>
          <p className="mt-1">Path length <span className="num text-lg text-ink">{shown}</span> cut{shown === 1 ? '' : 's'} · <span className="num">{left}</span> window{left === 1 ? '' : 's'} left with it</p>
          <ol className="mt-2 max-h-28 space-y-0.5 overflow-y-auto text-xs text-muted">
            {cuts.slice(0, shown).map((c, i) => <li key={i} className="num">Cut {i + 1}: {CLOUD_LABELS[c.dim]} at {c.value.toFixed(2)} → {c.remaining} left</li>)}
          </ol>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="primary" disabled={done} icon={<Scissors aria-hidden className="h-4 w-4" />} onClick={cut}>{done ? 'Isolated' : 'Make a random cut'}</Button>
            <Button size="sm" variant="ghost" icon={<Shuffle aria-hidden className="h-4 w-4" />} onClick={newCuts}>New random cuts</Button>
          </div>
        </div>
      )}
      <p className="text-xs text-muted">
        Isolated so far: outlier {isolated.outlier !== undefined ? `in ${isolated.outlier} cuts` : '–'}, middle {isolated.dense !== undefined ? `in ${isolated.dense} cuts` : '–'}.
        {averages && <> Over 200 random trials (in the scaled cloud): outlier <span className="num text-ink">{averages.outlier.toFixed(1)}</span> cuts on average, middle <span className="num text-ink">{averages.dense.toFixed(1)}</span>. One trial can go either way; the average is what the score uses.</>}
      </p>
    </div>
  );
}

const pct = (v: number | null) => (v === null ? 'n/a' : `${Math.round(v * 100)} %`);
function PrfRow({ who, p }: { who: string; p: Prf | null }) {
  return (
    <tr className="border-t border-line">
      <th scope="row" className="px-3 py-1.5 text-left font-medium">{who}</th>
      <td className="num px-3 py-1.5">{p ? pct(p.precision) : '…'}</td>
      <td className="num px-3 py-1.5">{p ? pct(p.recall) : '…'}</td>
      <td className="num px-3 py-1.5">{p ? `${p.tp + p.fp}` : '…'}</td>
    </tr>
  );
}

function RoundWidget({ n }: WidgetProps) {
  const r = useLevel3((s) => s.round);
  const { startRound, flag, tick } = useLevel3.getState();
  useEffect(() => {
    if (r.phase !== 'running') return;
    const id = window.setInterval(tick, (ROUND.seconds * 1000) / ROUND.items);
    const onKey = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'f' && !(e.target instanceof HTMLInputElement)) flag(); };
    window.addEventListener('keydown', onKey);
    return () => { window.clearInterval(id); window.removeEventListener('keydown', onKey); };
  }, [r.phase, tick, flag]);
  useEffect(() => { if (r.phase === 'done') useLevelRuns.getState().reach(n, 'round-done'); }, [r.phase, n]);
  const truthN = useMemo(() => ROUND.anomalous, []);
  if (r.phase === 'idle') return <Button variant="primary" onClick={startRound}>Start the 30-second round</Button>;
  if (r.phase === 'running') {
    const flagged = r.flags[r.index] ?? false;
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Button variant={flagged ? 'primary' : 'secondary'} aria-pressed={flagged} icon={<Flag aria-hidden className="h-4 w-4" />} onClick={flag}>
          {flagged ? 'Flagged' : 'Flag as anomalous'}
        </Button>
        <span className="num text-sm text-muted">Window {r.index + 1} of {ROUND.items} · {ROUND.seconds - r.index} s left · key F</span>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <table className="w-full text-sm">
        <caption className="sr-only">Your result and the model's</caption>
        <thead className="text-xs text-muted"><tr><th /><th scope="col" className="px-3 text-left font-normal">Precision</th><th scope="col" className="px-3 text-left font-normal">Recall</th><th scope="col" className="px-3 text-left font-normal">Flags</th></tr></thead>
        <tbody><PrfRow who="You" p={r.you} /><PrfRow who="Isolation Forest" p={r.modelMissing ? null : r.model} /></tbody>
      </table>
      <p className="text-xs text-muted">
        {truthN} of {ROUND.items} windows were degrading (simulator ground truth). {r.modelMissing ? 'Model not trained yet: run npm run ml to see its result.' : 'The model judged each window on its own, against its alert threshold.'}
      </p>
      <Button size="sm" variant="ghost" onClick={startRound}>Try again</Button>
    </div>
  );
}

export const WIDGETS_3: Record<string, ComponentType<WidgetProps>> = { cloud: CloudWidget, isolate: IsolateWidget, round: RoundWidget };
