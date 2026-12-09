import { Check, X } from 'lucide-react';
import { ui } from '../../../audio/sfx';
import { qKey, type Question } from '../../../learn/steps';
import { cx } from '../../cx';

export function QuizStep({ step, questions, answers, onAnswer }: {
  step: number; questions: readonly Question[]; answers: Record<string, number>; onAnswer: (q: number, choice: number) => void;
}) {
  return (
    <ol className="space-y-4">
      {questions.map((q, i) => {
        const chosen = answers[qKey(step, i)];
        const answered = chosen !== undefined;
        const right = chosen === q.answer;
        return (
          <li key={q.q}>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-ink">{i + 1}. {q.q}</legend>
              <div className="grid gap-1.5">
                {q.options.map((o, j) => {
                  const picked = chosen === j;
                  return (
                    <button key={o} type="button" aria-pressed={picked} disabled={right}
                      onClick={() => { onAnswer(i, j); if (j === q.answer) ui.success(); else ui.wrong(); }}
                      className={cx('flex items-center gap-2 rounded-card border px-3 py-2 text-left text-sm transition duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink',
                        picked && right ? 'border-ok bg-ok-tint text-ink' : picked ? 'border-crit bg-crit-tint text-ink' : 'border-line bg-panel text-ink hover:bg-inset disabled:opacity-60')}>
                      {picked && (right ? <Check aria-hidden className="h-4 w-4 text-ok-ink" /> : <X aria-hidden className="h-4 w-4 text-crit-ink" />)}
                      <span className="flex-1">{o}</span>
                      {picked && <span className="text-xs">{right ? 'Correct' : 'Not quite'}</span>}
                    </button>
                  );
                })}
              </div>
              {answered && (
                <p role="status" className="mt-2 text-xs text-muted">
                  {right ? q.explain : 'Have another look and try again.'}
                </p>
              )}
            </fieldset>
          </li>
        );
      })}
    </ol>
  );
}
