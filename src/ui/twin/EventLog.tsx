/** Event log: sim timestamps, one line per state change, fault, stop, repair or link change. Newest first. */
import { ScrollText } from 'lucide-react';
import { Card } from '../components/Card';
import { cx } from '../cx';
import type { EventLevel } from '../live/events';
import { simClock } from '../live/labels';
import { useLiveSim } from '../liveSim';

/** A text tag as well as a colour, so the level never relies on colour alone. */
const TAG: Record<EventLevel, { word: string; cls: string }> = {
  ok: { word: 'ok  ', cls: 'text-ok-ink' },
  info: { word: 'info', cls: 'text-muted' },
  warn: { word: 'warn', cls: 'text-warn-ink' },
  crit: { word: 'crit', cls: 'text-crit-ink' },
};

export function EventLog() {
  const events = useLiveSim((s) => s.events);
  return (
    <Card data-demo="card-events" title="Event log" eyebrow="Sim time" action={<ScrollText aria-hidden className="h-5 w-5 text-muted" />}>
      <ol
        aria-label="Event log, newest first"
        tabIndex={0}
        className="flex max-h-56 min-h-[96px] flex-col gap-1 overflow-y-auto rounded-[10px] border border-line bg-inset p-3 font-mono text-xs leading-relaxed focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
      >
        {events.length === 0 && <li className="text-muted">No events yet.</li>}
        {[...events].reverse().map((e) => (
          <li key={e.id} className="grid grid-cols-[auto_auto_minmax(0,1fr)] gap-2">
            <span className="text-muted" style={{ fontVariantNumeric: 'tabular-nums' }}>{simClock(e.t)}</span>
            <span className={cx('whitespace-pre', TAG[e.level].cls)}>{TAG[e.level].word}</span>
            <span className="text-ink">{e.text}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
