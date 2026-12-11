import { Check, Eye, Lightbulb, RotateCcw, SkipForward, X } from 'lucide-react';
import { ui } from '../../../audio/sfx';
import { isSettled, qKey, type Question, type RunState } from '../../../learn/steps';
import { Button } from '../../components/Button';
import { cx } from '../../cx';

export function QuizStep({ step, questions, run, onAnswer, onHint, onShow, onSkip, onUnskip }: {
  step: number;
  questions: readonly Question[];
  run: RunState;
  onAnswer: (q: number, choice: number) => void;
  onHint: (q: number) => void;
  onShow: (q: number) => void;
  onSkip: (q: number) => void;
  onUnskip: (q: number) => void;
}) {
  return (
    <ol className="space-y-4">
      {questions.map((q, i) => {
        const key = qKey(step, i);
        const chosen = run.answers[key];
        const shown = run.shown.includes(key);
        const skipped = run.skipped.includes(key);
        const right = chosen === q.answer && !shown;
        const settled = isSettled(q, run, key);
        const hint = run.hints[key];
        const hintId = `hint-${key}`;
        return (
          <li key={q.q}>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-ink">
                {i + 1}. {q.q}
                {shown && <span className="ml-2 inline-flex items-center gap-1 rounded-pill border border-line bg-inset px-2 py-0.5 align-middle text-xs font-normal text-muted"><Eye aria-hidden className="h-3 w-3" />Answer shown</span>}
                {skipped && <span className="ml-2 inline-flex items-center gap-1 rounded-pill border border-line bg-inset px-2 py-0.5 align-middle text-xs font-normal text-muted"><SkipForward aria-hidden className="h-3 w-3" />Skipped</span>}
              </legend>
              <div className="grid gap-1.5">
                {q.options.map((o, j) => {
                  const picked = chosen === j && !shown;
                  const reveal = shown && j === q.answer;
                  return (
                    <button key={o} type="button" aria-pressed={picked} disabled={settled}
                      onClick={() => { onAnswer(i, j); if (j === q.answer) ui.success(); else ui.wrong(); }}
                      className={cx('flex items-center gap-2 rounded-card border px-3 py-2 text-left text-sm transition duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink',
                        reveal || (picked && right) ? 'border-ok bg-ok-tint text-ink' : picked ? 'border-crit bg-crit-tint text-ink' : 'border-line bg-panel text-ink hover:bg-inset disabled:opacity-60')}>
                      {(reveal || (picked && right)) && <Check aria-hidden className="h-4 w-4 text-ok-ink" />}
                      {picked && !right && <X aria-hidden className="h-4 w-4 text-crit-ink" />}
                      <span className="flex-1">{o}</span>
                      {reveal && <span className="text-xs">Correct answer</span>}
                      {picked && <span className="text-xs">{right ? 'Correct' : 'Not quite'}</span>}
                    </button>
                  );
                })}
              </div>
              {!settled && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {hint !== 'closed' && (
                    <Button size="sm" variant="ghost" aria-expanded={hint === 'open'} aria-controls={hintId} onClick={() => onHint(i)}
                      icon={<Lightbulb aria-hidden className="h-4 w-4" />}>{hint === 'open' ? 'Close hint' : 'Hint'}</Button>
                  )}
                  {hint === 'closed' && <span className="text-xs text-muted">Hint used</span>}
                  <Button size="sm" variant="ghost" onClick={() => onShow(i)} icon={<Eye aria-hidden className="h-4 w-4" />}>Show answer</Button>
                  <Button size="sm" variant="ghost" onClick={() => onSkip(i)} icon={<SkipForward aria-hidden className="h-4 w-4" />}>Skip</Button>
                </div>
              )}
              {skipped && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted">Skipped: counts as not correct. You can still finish the quiz.</span>
                  <Button size="sm" variant="ghost" onClick={() => onUnskip(i)} icon={<RotateCcw aria-hidden className="h-4 w-4" />}>Answer it now</Button>
                  <Button size="sm" variant="ghost" onClick={() => onShow(i)} icon={<Eye aria-hidden className="h-4 w-4" />}>Show answer</Button>
                </div>
              )}
              {hint === 'open' && !settled && (
                <p id={hintId} role="note" className="mt-2 flex gap-1.5 rounded-card border border-line bg-inset p-2 text-xs text-ink">
                  <Lightbulb aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" /><span><span className="font-medium">Hint: </span>{q.hint}</span>
                </p>
              )}
              {(chosen !== undefined || shown) && !skipped && (
                <p role="status" className="mt-2 text-xs text-muted">
                  {right || shown ? q.explain : 'Have another look and try again.'}
                </p>
              )}
            </fieldset>
          </li>
        );
      })}
    </ol>
  );
}
