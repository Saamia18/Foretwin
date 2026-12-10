/**
 * "Plain alarm vs Foretwin" for the current run. Gradual faults: when each first alerted on the
 * faulty machine and the lead time before it stopped, whichever came first. Sudden faults:
 * detection delay, and a plain statement that sudden stops cannot be predicted.
 */
import { MACHINES } from '../../sim/config';
import { Card } from '../components/Card';
import { cx } from '../cx';
import { faultLabel, simClock } from '../live/labels';
import { leadTime, type AlarmTimeline as Timeline } from '../live/timeline';
import { useLiveSim } from '../liveSim';

const mins = (n: number) => `${n} min`;

function Marker({ at, from, span, cls, label }: { at: number; from: number; span: number; cls: string; label: string }) {
  const left = Math.min(100, Math.max(0, ((at - from) / span) * 100));
  return <span aria-hidden title={label} className={cx('absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-pill border-2 border-panel', cls)} style={{ left: `${left}%` }} />;
}

function Row({ name, at, watch, from, span, stopped, cls }: { name: string; at: number | null; watch?: number | null; from: number; span: number; stopped: number | null; cls: string }) {
  const lead = leadTime(at, stopped);
  const text = at === null ? (stopped === null ? 'not fired yet' : 'did not fire before the stop') : `fired at ${simClock(at)}${lead !== null ? `, ${lead >= 0 ? `${mins(lead)} before the stop` : `${mins(-lead)} after the stop`}` : ''}`;
  return (
    <div className="grid grid-cols-[92px_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5">
      <span className="text-xs font-medium text-ink">{name}</span>
      <span className="relative h-4 rounded-pill bg-inset">
        {watch != null && <Marker at={watch} from={from} span={span} cls="bg-warn/50" label={`Watch at ${simClock(watch)}`} />}
        {at !== null && <Marker at={at} from={from} span={span} cls={cls} label={`${name} at ${simClock(at)}`} />}
        {stopped !== null && <span aria-hidden className="absolute inset-y-0 w-0.5 bg-crit" style={{ left: `${Math.min(100, ((stopped - from) / span) * 100)}%` }} />}
      </span>
      <span />
      <span className="text-xs text-muted">{text}</span>
    </div>
  );
}

function Gradual({ tl }: { tl: Timeline }) {
  const events = [tl.watch, tl.alert, tl.plain, tl.stopped].filter((x): x is number => x !== null);
  const from = Math.max(tl.start, Math.min(tl.now - 60, ...events.map((e) => e - 15)));
  const to = Math.max(tl.now, tl.stopped ?? 0, from + 30);
  const span = to - from;
  let verdict: string;
  if (tl.alert !== null && tl.plain !== null) {
    const d = tl.plain - tl.alert;
    verdict = d === 0 ? 'In this run both alerted at the same sample.' : d > 0 ? `In this run Foretwin alerted ${mins(d)} before the plain alarm.` : `In this run the plain alarm alerted ${mins(-d)} before Foretwin.`;
  } else if (tl.alert !== null) verdict = 'In this run only Foretwin has alerted so far.';
  else if (tl.plain !== null) verdict = 'In this run only the plain alarm has alerted so far.';
  else verdict = 'Neither has alerted yet in this run.';
  return (
    <div className="flex flex-col gap-2">
      <Row name="Foretwin" at={tl.alert} watch={tl.watch} from={from} span={span} stopped={tl.stopped} cls="bg-trace-vib" />
      <Row name="Plain alarm" at={tl.plain} from={from} span={span} stopped={tl.stopped} cls="bg-muted" />
      <div className="grid grid-cols-[92px_minmax(0,1fr)] gap-x-3 text-[11px] text-muted">
        <span />
        <span className="num flex justify-between"><span>{simClock(from)}</span><span>{tl.stopped !== null ? `stopped ${simClock(tl.stopped)}` : `now ${simClock(tl.now)}`}</span></span>
      </div>
      <p className="text-sm text-ink">{verdict}</p>
      <p className="text-xs text-muted">
        Foretwin = first Warning (faint dot = first Watch). Plain alarm = fixed vibration and temperature limits. One simulated run; results across held-out runs are on the Model page.
      </p>
    </div>
  );
}

function Sudden({ tl }: { tl: Timeline }) {
  const after = (x: number | null) => (x === null || tl.stopped === null ? null : x - tl.stopped);
  const flag = after(tl.alert ?? tl.watch);
  const diag = after(tl.diagnosed);
  const plain = after(tl.plain);
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="text-ink">Sudden stops cannot be predicted: there is no warning to give. What counts is how quickly the stop is flagged and diagnosed.</p>
      {tl.stopped === null ? (
        <p className="text-muted">The machine has not stopped yet.</p>
      ) : (
        <ul className="flex flex-col gap-1 text-muted">
          <li>Stopped at <span className="num text-ink">{simClock(tl.stopped)}</span>.</li>
          <li>Root-cause card named it: {diag === null ? 'not yet' : <span className="num text-ink">{diag === 0 ? 'at the stop' : `after ${mins(diag)}`}</span>}.</li>
          <li>Anomaly model flagged it ({tl.alert !== null ? 'Warning' : 'Watch'}): {flag === null ? 'not yet' : <span className="num text-ink">after {mins(flag)}</span>}.</li>
          <li>Plain alarm: {plain === null ? 'has not fired' : <span className="num text-ink">after {mins(plain)}</span>}.</li>
        </ul>
      )}
    </div>
  );
}

export function AlarmTimeline() {
  const ml = useLiveSim((s) => s.ml);
  const tl = ml.timeline;
  return (
    <Card data-demo="card-timeline" data-tour="timeline" title="Plain alarm vs Foretwin" eyebrow={tl ? `This run · ${tl.machine} ${MACHINES[tl.machine].name} · ${faultLabel(tl.fault).toLowerCase()} (${tl.mode})` : 'This run'}>
      {ml.status !== 'ready' ? (
        <p className="text-sm text-muted">{ml.status === 'loading' ? 'Loading the models…' : 'Model not trained yet. Run npm run ml.'}</p>
      ) : !tl ? (
        <p className="text-sm text-muted">Pick a fault scenario or inject a gradual fault to compare when each alarm fires.</p>
      ) : tl.mode === 'sudden' ? (
        <Sudden tl={tl} />
      ) : (
        <Gradual tl={tl} />
      )}
    </Card>
  );
}
