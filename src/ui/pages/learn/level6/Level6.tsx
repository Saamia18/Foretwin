import { useEffect, useState, type ComponentType } from 'react';
import { CircleCheck, CirclePause, Clock, Lightbulb, OctagonAlert, type LucideIcon } from 'lucide-react';
import { useLevelRuns } from '../../../../learn/levelRuns';
import { CASE, caseActionKey, POINTS, type CaseAction } from '../../../../learn/levels/cascadeCase';
import type { Step } from '../../../../learn/steps';
import { FORWARD } from '../../../../lab/forward';
import { MACHINES } from '../../../../sim/config';
import { MACHINE_IDS, type MachineId, type RunState } from '../../../../sim/types';
import { Button } from '../../../components/Button';
import { STATUS } from '../../../components/status';
import { cx } from '../../../cx';
import { RUN_STATE_WORD, simClock } from '../../../live/labels';
import type { WidgetProps } from '../LevelPage';
import { elapsed, incident, useLevel6 } from './store';

const ZONES: { name: string; ids: MachineId[] }[] = [
  { name: 'Preparation', ids: ['M1', 'M2', 'M3'] },
  { name: 'Line', ids: ['M4', 'M5', 'M6', 'M7'] },
  { name: 'Conveying and utilities', ids: ['M8', 'M9'] },
];
const STATE_ICON: Record<RunState, { icon: LucideIcon; cls: string }> = {
  running: { icon: CircleCheck, cls: 'text-ok-ink' },
  starved: { icon: CirclePause, cls: 'text-warn-ink' },
  blocked: { icon: CirclePause, cls: 'text-warn-ink' },
  tripped: { icon: OctagonAlert, cls: 'text-crit-ink' },
  failed: { icon: OctagonAlert, cls: 'text-crit-ink' },
};
const name = (m: MachineId) => MACHINES[m].name;
const lower = (m: MachineId) => MACHINES[m].short.toLowerCase();

/** Re-renders twice a second while the case clock runs. */
function useNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [running]);
  return now;
}

export function Level6Visual(_: { step: Step | null }) {
  const { openedAt, alerts, score, resp } = useLevel6();
  const inc = incident();
  const now = useNow(openedAt !== null && !score);
  const e = score ? resp ?? 0 : elapsed(openedAt, now);
  return (
    <div className="flex h-full flex-col gap-3 overflow-auto rounded-card border border-line bg-panel p-3">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <span>Incident board: a real seeded run, as it stood when the case opened at <span className="num text-ink">{simClock(inc.t0)}</span>.</span>
        {openedAt !== null && (
          <span className="inline-flex items-center gap-1 text-ink"><Clock aria-hidden className="h-3.5 w-3.5" />
            Case clock <span className="num">{simClock(inc.t0 + e)}</span> (<span className="num">+{e}</span> min){score ? ', decided' : ''}
          </span>
        )}
      </p>
      {ZONES.map((z) => (
        <div key={z.name}>
          <p className="mb-1 text-xs font-medium text-muted">{z.name}</p>
          <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {z.ids.map((m) => {
              const st = inc.board[m], si = STATE_ICON[st];
              const al = alerts && alerts !== 'missing' ? alerts[m] : null;
              const AlertIcon = al ? STATUS[al].icon : null;
              const isRoot = score && m === inc.root;
              return (
                <li key={m} className={cx('rounded-card border bg-inset px-2 py-1.5 text-xs', isRoot ? 'border-crit border-2' : 'border-line')}>
                  <p className="font-medium text-ink"><span className="num">{m}</span> {MACHINES[m].short}</p>
                  <p className={cx('flex items-center gap-1', si.cls)}><si.icon aria-hidden className="h-3.5 w-3.5" />{RUN_STATE_WORD[st]}</p>
                  {al && AlertIcon && <p className={cx('flex items-center gap-1', STATUS[al].iconClass)}><AlertIcon aria-hidden className="h-3.5 w-3.5" />Alert: {STATUS[al].label}</p>}
                  {isRoot && <p className="font-medium text-crit-ink">Root cause (ground truth)</p>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <p className="text-xs text-muted">
        {alerts === null ? 'Loading alert levels…' : alerts === 'missing' ? 'Model not trained yet: run npm run ml to see alert levels. Run states are shown.' : 'Alert levels come from the anomaly model; run states from the simulator.'}
      </p>
    </div>
  );
}

function BoardWidget({ n }: WidgetProps) {
  const { open, again, score } = useLevel6();
  useEffect(() => { if (score) again(); open(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const inc = incident();
  return (
    <div className="space-y-2">
      <p className="text-sm text-ink">
        <span className="num">{inc.affected.length}</span> machines are not running normally: {inc.affected.map((m) => `${lower(m)} (${RUN_STATE_WORD[inc.board[m]].toLowerCase()})`).join(', ')}.
      </p>
      <Button variant="primary" onClick={() => useLevelRuns.getState().reach(n, 'read-board')}>I have read the board</Button>
    </div>
  );
}

function RootWidget({ n }: WidgetProps) {
  const { guesses, hintShown, hint, guess, showHint } = useLevel6();
  const inc = incident();
  const right = guesses.includes(inc.root);
  useEffect(() => { if (right) useLevelRuns.getState().reach(n, 'named'); }, [right, n]);
  const last = guesses[guesses.length - 1];
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Root cause" className="grid grid-cols-3 gap-1.5">
        {MACHINE_IDS.map((m) => {
          const tried = guesses.includes(m);
          return (
            <button key={m} type="button" disabled={right || tried} aria-pressed={tried} onClick={() => guess(m)}
              className={cx('rounded-pill border px-2 py-1 text-left text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink disabled:cursor-default',
                tried && m === inc.root ? 'border-ok-ink bg-ok-tint text-ok-ink' : tried ? 'border-line bg-panel text-faint line-through' : 'border-line bg-inset text-ink hover:border-faint')}>
              <span className="num">{m}</span> {MACHINES[m].short}
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className="text-sm">
        {right && <p className="text-ok-ink">Right: the {name(inc.root).toLowerCase()} started it{guesses.length === 1 ? ', on the first try' : ''}.</p>}
        {!right && last && <p className="text-ink">Not the {lower(last)}. Think about what the stopped machines share.</p>}
      </div>
      {!right && guesses.length >= 1 && !hintShown && (
        <Button size="sm" icon={<Lightbulb aria-hidden className="h-4 w-4" />} onClick={showHint}>Show the Likely root cause hint</Button>
      )}
      {hintShown && (
        <div className="rounded-card border border-line bg-panel p-3 text-sm">
          <p className="font-medium text-ink">Likely root cause{hint?.root ? `: ${hint.root} ${name(hint.root)}` : ''}</p>
          {hint ? <p className="mt-1 text-muted">{hint.chain || 'No clear root cause.'}</p> : <p className="mt-1 text-muted">Loading…</p>}
          {hint?.ranked[0] && <ul className="mt-1 list-disc pl-5 text-xs text-muted">{hint.ranked[0].reasons.slice(0, 3).map((r) => <li key={r}>{r}</li>)}</ul>}
        </div>
      )}
    </div>
  );
}

function actionLabel(a: CaseAction): string {
  if (a.kind === 'repair') return `Stop the ${lower(a.machine)} for ${FORWARD.maintSamples} min and repair it`;
  if (a.kind === 'slow') return `Slow the line to ${Math.round(FORWARD.slowFactor * 100)} %`;
  return 'Carry on (do nothing)';
}

function RespondWidget({ n }: WidgetProps) {
  const { openedAt, guesses, action, score, resp, choose, submit } = useLevel6();
  const now = useNow(openedAt !== null && !score);
  const [machine, setMachine] = useState<MachineId>(() => guesses[guesses.length - 1] ?? 'M1');
  useEffect(() => { if (score) useLevelRuns.getState().reach(n, 'acted'); }, [score, n]);
  const e = score ? resp ?? 0 : elapsed(openedAt, now);
  const options: CaseAction[] = [{ kind: 'repair', machine }, { kind: 'slow' }, { kind: 'carry-on' }];
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm text-ink">
        Machine to repair
        <select value={machine} disabled={!!score} onChange={(ev) => { const m = ev.target.value as MachineId; setMachine(m); if (action?.kind === 'repair') choose({ kind: 'repair', machine: m }); }}
          className="rounded-pill border border-line bg-inset px-2 py-1 text-sm">
          {MACHINE_IDS.map((m) => <option key={m} value={m}>{m} {name(m)}</option>)}
        </select>
      </label>
      <div role="radiogroup" aria-label="Action" className="space-y-1.5">
        {options.map((a) => {
          const sel = action !== null && caseActionKey(action) === caseActionKey(a);
          return (
            <button key={a.kind} type="button" role="radio" aria-checked={sel} disabled={!!score} onClick={() => choose(a)}
              className={cx('block w-full rounded-pill border px-3 py-1.5 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink',
                sel ? 'border-ink bg-ink text-panel' : 'border-line bg-inset text-ink hover:border-faint')}>{actionLabel(a)}</button>
          );
        })}
      </div>
      {!score && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" disabled={!action} onClick={() => submit(Date.now())}>Decide now</Button>
          <span className="text-xs text-muted">Response time so far: <span className="num text-ink">{e}</span> sim-min (speed points fall to 0 at {CASE.respMax}).</span>
        </div>
      )}
      {score && action && (
        <div className="space-y-2 rounded-card border border-line bg-panel p-3 text-sm" aria-live="polite">
          <p className="font-medium text-ink">Assessment score <span className="num">{Math.round(score.total)}</span> / 100: {score.passed ? 'passed' : `not passed yet (${POINTS.pass} needed)`}.</p>
          <ul className="space-y-0.5 text-muted">
            <li>Root cause: <span className="num text-ink">{score.root}</span> / {POINTS.rootFirst}</li>
            <li>Action: <span className="num text-ink">{Math.round(score.action)}</span> / {POINTS.action}</li>
            <li>Speed ({e} sim-min): <span className="num text-ink">{Math.round(score.response)}</span> / {POINTS.response}</li>
          </ul>
          <p className="text-muted">
            Over the {CASE.horizon / 60} hours from when the case opened, {actionLabel(action).toLowerCase()} packed <span className="num text-ink">{Math.round(score.bottles)}</span> bottles;
            doing nothing packed <span className="num text-ink">{Math.round(score.doNothing)}</span>; the best action at your response time ({actionLabel(score.bestAction).toLowerCase()}) packed <span className="num text-ink">{Math.round(score.best)}</span>.
          </p>
          <p className="text-xs text-muted">All from forward runs of the simulator on the same seed.</p>
        </div>
      )}
    </div>
  );
}

export const WIDGETS_6: Record<string, ComponentType<WidgetProps>> = { board: BoardWidget, root: RootWidget, respond: RespondWidget };
