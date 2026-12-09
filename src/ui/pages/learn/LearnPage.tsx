import { useEffect } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { LEVELS } from '../../../learn/levels';
import { useProgress } from '../../../learn/progress';
import { SHIFT } from '../../../learn/shift/engine';
import { useSceneStore } from '../../../three/sceneStore';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { BadgeGrid, RankCard } from './ProgressPanel';
import { ShiftResultView } from './ShiftResult';
import { ShiftView } from './ShiftView';
import { useShift } from './shiftStore';

export function LearnPage() {
  const phase = useShift((s) => s.phase);
  // Leaving the page pauses a running shift; it resumes from the same sample when you come back.
  useEffect(() => () => { useShift.getState().pause(); useSceneStore.getState().closeCard(); }, []);
  if (phase === 'loading' || phase === 'running' || phase === 'paused') return <ShiftView />;
  if (phase === 'done') return <ShiftResultView />;
  return <Overview />;
}

function Overview() {
  const p = useProgress((s) => s.progress);
  const start = useShift((s) => s.start);
  const last = p.assessments[p.assessments.length - 1];
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      <header>
        <h1 className="text-xl text-ink">Training mode</h1>
        <p className="mt-1 text-sm text-muted">Six short levels on the live twin, then the Shift Manager assessment. Progress is stored only in this browser.</p>
      </header>
      <div className="grid gap-5 md:grid-cols-2">
        <RankCard />
        <Card eyebrow="Final assessment" title="Shift Manager">
          <p className="text-sm text-ink">
            Run a {SHIFT.samples / 60}-hour shift of the plant in {SHIFT.samples / SHIFT.samplesPerSecond / 60} minutes. Faults will appear at random:
            inspect machines, slow the line, schedule maintenance or stop a machine.
          </p>
          <p className="mt-2 text-sm text-muted">Scored on output, energy per bottle, how quickly you respond, and unnecessary stops.</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button variant="primary" icon={<ClipboardCheck aria-hidden className="h-4 w-4" />} onClick={start}>Start the shift</Button>
            {last && <span className="text-sm text-muted">Last result: <span className="num text-ink">{last.score}</span> (grade {last.grade})</span>}
          </div>
        </Card>
      </div>
      <Card eyebrow="Levels" title="Six levels">
        <ol className="grid gap-2 sm:grid-cols-2">
          {LEVELS.map((l) => {
            const done = p.levels.includes(l.n);
            return (
              <li key={l.n} className="flex items-center gap-3 rounded-card border border-line bg-inset px-3 py-2">
                <span aria-hidden className="num flex h-7 w-7 shrink-0 items-center justify-center rounded-pill border border-line bg-panel text-xs text-muted">{l.n}</span>
                <span className="min-w-0 flex-1 text-sm text-ink">{l.title}</span>
                <span className="text-xs text-muted">{done ? 'Completed' : 'In preparation'}</span>
              </li>
            );
          })}
        </ol>
      </Card>
      <Card eyebrow="Badges" title="Eight badges">
        <BadgeGrid />
      </Card>
    </div>
  );
}
