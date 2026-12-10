import { useEffect, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { LEVEL_DEFS } from '../../../learn/levels';
import { learnView } from '../../../learn/routes';
import { isOpen } from '../../../learn/trail';
import { useProgress } from '../../../learn/progress';
import { SHIFT } from '../../../learn/shift/engine';
import { useSceneStore } from '../../../three/sceneStore';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { BadgeGrid, RankCard } from './ProgressPanel';
import { ShiftBriefing } from './ShiftBriefing';
import { ShiftResultView } from './ShiftResult';
import { ShiftView } from './ShiftView';
import { LevelPage } from './LevelPage';
import { TrailMap } from './TrailMap';
import { useShift } from './shiftStore';

export function LearnPage() {
  const phase = useShift((s) => s.phase);
  const n = useLevelParam();
  const completed = useProgress((s) => s.progress.levels);
  const level = n !== null ? LEVEL_DEFS[n] : undefined;
  const open = !!level && isOpen(level.n, completed);
  // Leaving the page pauses a running shift; it resumes from the same sample when you come back.
  useEffect(() => () => { useShift.getState().pause(); useSceneStore.getState().closeCard(); }, []);
  switch (learnView(phase, n, open)) {
    case 'level': return <LevelPage key={level!.n} level={level!} />;
    case 'briefing': return <ShiftBriefing />;
    case 'shift': return <ShiftView />;
    case 'result': return <ShiftResultView />;
    default: return <Overview notice={n !== null ? `Level ${n} is not available yet.` : null} />;
  }
}

/** "#/learn/3" opens Level 3 (if it is open); anything else shows the trail. */
function useLevelParam(): number | null {
  const read = () => { const m = /^#\/learn\/(\d+)/.exec(window.location.hash); return m ? Number(m[1]) : null; };
  const [n, setN] = useState(read);
  useEffect(() => {
    const on = () => setN(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return n;
}

function Overview({ notice }: { notice: string | null }) {
  const p = useProgress((s) => s.progress);
  const start = useShift((s) => s.brief);
  const last = p.assessments[p.assessments.length - 1];
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      <header>
        <h1 className="text-xl text-ink">Training mode</h1>
        <p className="mt-1 text-sm text-muted">Short levels on the live twin, then the Shift Manager assessment. Progress is stored only in this browser.</p>
        {notice && <p role="status" className="mt-2 text-sm text-ink">{notice}</p>}
      </header>
      <div className="grid gap-5 md:grid-cols-2">
        <RankCard />
        <Card data-tour="assessment" data-demo="assessment" eyebrow="Final assessment" title="Shift Manager">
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
      <TrailMap />
      <Card eyebrow="Badges" title="Eight badges">
        <BadgeGrid />
      </Card>
    </div>
  );
}
