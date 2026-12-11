import { useEffect, useRef, useState, type ComponentType } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, RotateCcw } from 'lucide-react';
import { ui } from '../../../audio/sfx';
import { doiUrl, referenceById } from '../../../content/references';
import { runOf, useLevelRuns } from '../../../learn/levelRuns';
import { useProgress } from '../../../learn/progress';
import { LEARN_HASH, levelHash } from '../../../learn/routes';
import { canAdvance, currentStep, hintOpen, quizScore, type LevelDef, type RunState as LevelRun, type Step } from '../../../learn/steps';
import { BUILT_LEVELS, isOpen } from '../../../learn/trail';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Drawer } from '../../components/Drawer';
import { prefersReducedMotion } from '../../overlay/useTrackRect';
import { TwoPane } from '../../shell/TwoPane';
import { Level1Visual, WIDGETS_1 } from './level1/Level1';
import { Level2Visual, WIDGETS_2 } from './level2/Level2';
import { Level3Visual, WIDGETS_3 } from './level3/Level3';
import { Level4Visual, WIDGETS_4 } from './level4/Level4';
import { Level5Visual, WIDGETS_5 } from './level5/Level5';
import { Level6Visual, WIDGETS_6 } from './level6/Level6';
import { QuizStep } from './QuizStep';
import { RichText } from './RichText';
import { Robot, type Mood } from './Robot';

/** Matches TwoPane's stacked layout (Tailwind lg is 1100px). */
const STACKED = '(max-width: 1099.98px)';

export interface WidgetProps { n: number }
const WIDGETS: Record<string, ComponentType<WidgetProps>> = { ...WIDGETS_1, ...WIDGETS_2, ...WIDGETS_3, ...WIDGETS_4, ...WIDGETS_5, ...WIDGETS_6 };
const VISUALS: Record<number, ComponentType<{ step: Step | null }>> = { 1: Level1Visual, 2: Level2Visual, 3: Level3Visual, 4: Level4Visual, 5: Level5Visual, 6: Level6Visual };

function moodFor(step: Step | null, ready: boolean, run: LevelRun): Mood {
  if (!step) return 'happy';
  if (step.kind === 'read') return 'neutral';
  if (step.kind === 'quiz') {
    if (hintOpen(run)) return 'thinking';
    const wrong = step.questions.some((q, i) => { const k = `${run.step}-${i}`; const a = run.answers[k]; return a !== undefined && a !== q.answer && !run.shown.includes(k) && !run.skipped.includes(k); });
    return wrong ? 'concerned' : ready ? 'happy' : 'thinking';
  }
  return ready ? 'happy' : 'thinking';
}

export function LevelPage({ level }: { level: LevelDef }) {
  const run = useLevelRuns((s) => runOf(s.runs, level.n));
  const { next, back, answer, toggleHint, showAnswer, skip, unskip, restart } = useLevelRuns.getState();
  const step = currentStep(level, run);
  const ready = canAdvance(level, run);
  const Visual = VISUALS[level.n]!;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [run.step, run.finished]);
  // Stacked layout (below lg): the guide card sits under the scene, so bring it into view on open, as the demo's highlight does.
  const guide = useRef<HTMLDivElement>(null);
  useEffect(() => { if (window.matchMedia(STACKED).matches) guide.current?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' }); }, []);
  return (
    <TwoPane scene={<Visual step={step} />}>
      <div ref={guide} className="flex flex-col gap-4">
      <a href={LEARN_HASH} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
        <ArrowLeft aria-hidden className="h-4 w-4" /> Back to the trail
      </a>
      {run.finished ? <Recap level={level} /> : step && (
        <Card data-demo="level-step" padded={false} className="p-4">
          <p className="text-xs uppercase tracking-wide text-muted">Level {level.n} · {level.title} · step {run.step + 1} of {level.steps.length}</p>
          <div aria-hidden className="mt-2 flex gap-1">{level.steps.map((_, i) => <span key={i} className={`h-1 flex-1 rounded-pill ${i <= run.step ? 'bg-ok' : 'bg-line'}`} />)}</div>
          <div className="mt-3 flex gap-3">
            <Robot mood={moodFor(step, ready, run)} />
            <div className="min-w-0 flex-1 rounded-card border border-line bg-inset p-3">
              <h2 ref={heading} tabIndex={-1} className="text-base font-medium text-ink outline-none">{step.title}</h2>
              {'body' in step && <p className="mt-1 text-sm leading-relaxed text-ink"><RichText text={step.body} /></p>}
            </div>
          </div>
          <div className="mt-4">
            {(step.kind === 'explore' || step.kind === 'task') && (() => { const W = WIDGETS[step.widget]; return W ? <W n={level.n} /> : null; })()}
            {step.kind === 'quiz' && <QuizStep step={run.step} questions={step.questions} run={run} onAnswer={(q, c) => answer(level.n, q, c)} onHint={(q) => toggleHint(level.n, q)} onShow={(q) => showAnswer(level.n, q)} onSkip={(q) => skip(level.n, q)} onUnskip={(q) => unskip(level.n, q)} />}
          </div>
          <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
            <Button size="sm" variant="ghost" disabled={run.step === 0} onClick={() => back(level.n)} icon={<ArrowLeft aria-hidden className="h-4 w-4" />}>Back</Button>
            {!ready && step.kind !== 'read' && <span className="text-xs text-muted">{step.kind === 'quiz' ? 'Answer all three (or show the answer) to finish.' : 'Complete the step to continue.'}</span>}
            <Button size="sm" variant="primary" disabled={!ready} onClick={() => { if (next(level.n)) ui.levelComplete(); }} icon={<ArrowRight aria-hidden className="h-4 w-4" />}>
              {run.step === level.steps.length - 1 ? 'Finish level' : 'Next'}
            </Button>
          </div>
        </Card>
      )}
      <button type="button" onClick={() => restart(level.n)} className="inline-flex items-center gap-1 self-start text-xs text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
        <RotateCcw aria-hidden className="h-3.5 w-3.5" /> Restart this level
      </button>
      </div>
    </TwoPane>
  );
}

function Recap({ level }: { level: LevelDef }) {
  const run = useLevelRuns((s) => runOf(s.runs, level.n));
  const completed = useProgress((s) => s.progress.levels);
  const [hood, setHood] = useState(false);
  const score = quizScore(level, run);
  const ref = referenceById(level.hood.reference);
  const nextOpen = BUILT_LEVELS.find((n) => n > level.n && isOpen(n, completed));
  return (
    <Card data-demo="level-step" padded={false} className="p-4">
      <div className="flex gap-3">
        <Robot mood="happy" />
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">Level {level.n} complete</p>
          <h2 tabIndex={-1} className="text-lg text-ink">{level.title}: recap</h2>
          <p className="text-sm text-muted">
            Quiz: <span className="num text-ink">{score.correct} of {score.total}</span> answered correctly at the first try
            {score.shown > 0 ? <>, <span className="num text-ink">{score.shown}</span> {score.shown === 1 ? 'answer' : 'answers'} shown</> : null}
            {score.skipped > 0 ? <>, <span className="num text-ink">{score.skipped}</span> skipped</> : null}.
          </p>
        </div>
      </div>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink">{level.recap.map((r) => <li key={r}>{r}</li>)}</ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" icon={<BookOpen aria-hidden className="h-4 w-4" />} onClick={() => setHood(true)}>Under the hood</Button>
        {nextOpen ? (
          <a href={levelHash(nextOpen)} className="inline-flex h-8 items-center rounded-pill border border-primary bg-primary px-3 text-sm font-medium text-on-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">Next: Level {nextOpen}</a>
        ) : (
          <a href={LEARN_HASH} className="inline-flex h-8 items-center rounded-pill border border-line bg-panel px-3 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">Back to the trail</a>
        )}
      </div>
      <Drawer open={hood} onClose={() => setHood(false)} title="Under the hood">
        <div className="space-y-3 text-sm text-ink">
          {level.hood.method.map((m) => <p key={m}>{m}</p>)}
          <p className="border-t border-line pt-3 text-xs text-muted">
            Reference: {ref.short}. <em>{ref.title}</em>. {ref.venue}.
            {ref.doi && <> <a href={doiUrl(ref.doi)} target="_blank" rel="noreferrer" className="break-all underline">doi:{ref.doi}</a></>}
          </p>
        </div>
      </Drawer>
    </Card>
  );
}
