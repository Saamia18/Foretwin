import { Activity, Award, BookOpen, CalendarCheck, Check, Clock, Flame, Lock, Search, ShieldCheck, Timer, type LucideIcon } from 'lucide-react';
import { useProgress } from '../../../learn/progress';
import { BADGES, bestGrade, currentStreak, dayKey, nextRank, rankIndex, RANKS } from '../../../learn/progressRules';
import { Card } from '../../components/Card';
import { cx } from '../../cx';

const ICONS: Record<string, LucideIcon> = {
  'first-shift': Clock, 'early-catch': Search, 'clean-sheet': ShieldCheck, 'steady-line': Activity,
  'quick-response': Timer, 'top-grade': Award, 'three-days': CalendarCheck, 'full-course': BookOpen,
};

export function RankCard() {
  const p = useProgress((s) => s.progress);
  const i = rankIndex(p);
  const next = nextRank(p);
  const streak = currentStreak(p.streak, dayKey(new Date()));
  const best = bestGrade(p);
  return (
    <Card data-tour="progress" data-demo="progress" eyebrow="Your progress" title={RANKS[i]!.name}>
      <ol aria-label="Ranks" className="mb-3 flex gap-1.5">
        {RANKS.map((r, k) => (
          <li key={r.name} className="flex-1">
            <span aria-hidden className={cx('block h-1.5 rounded-pill', k <= i ? 'bg-ok' : 'bg-line')} />
            <span className={cx('mt-1 block truncate text-xs', k === i ? 'font-medium text-ink' : 'text-muted')}>
              {r.name}{k === i && <span className="sr-only"> (current rank)</span>}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-sm text-muted">{next ? <>Next: <span className="text-ink">{next.name}</span>. {next.need}</> : 'Highest rank reached.'}</p>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <div className="rounded-card border border-line bg-inset px-3 py-2">
          <dt className="text-xs text-muted">Streak</dt>
          <dd className="num flex items-center gap-1 text-ink"><Flame aria-hidden className="h-4 w-4 text-warn" />{streak} {streak === 1 ? 'day' : 'days'}</dd>
        </div>
        <div className="rounded-card border border-line bg-inset px-3 py-2">
          <dt className="text-xs text-muted">Levels</dt>
          <dd className="num text-ink">{new Set(p.levels).size} of 6</dd>
        </div>
        <div className="rounded-card border border-line bg-inset px-3 py-2">
          <dt className="text-xs text-muted">Best grade</dt>
          <dd className="num text-ink">{best ?? '–'}</dd>
        </div>
      </dl>
    </Card>
  );
}

export function BadgeGrid({ highlight = [] }: { highlight?: readonly string[] }) {
  const earned = useProgress((s) => s.progress.badges);
  return (
    <ul aria-label="Badges" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {BADGES.map((b) => {
        const has = earned.includes(b.id);
        const Icon = ICONS[b.id] ?? Award;
        return (
          <li key={b.id} className={cx('flex flex-col items-center gap-1.5 rounded-card border p-3 text-center', has ? 'border-line bg-panel' : 'border-dashed border-line bg-inset', highlight.includes(b.id) && 'ring-2 ring-ok')}>
            <span aria-hidden className={cx('flex h-10 w-10 items-center justify-center rounded-pill border', has ? 'border-ok bg-ok-tint text-ok-ink' : 'border-line text-faint')}>
              <Icon className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <span className={cx('text-sm font-medium', has ? 'text-ink' : 'text-muted')}>{b.name}</span>
            <span className="text-xs text-muted">{b.how}</span>
            <span className={cx('inline-flex items-center gap-1 text-xs', has ? 'text-ok-ink' : 'text-faint')}>
              {has ? <><Check aria-hidden className="h-3 w-3" />Earned</> : <><Lock aria-hidden className="h-3 w-3" />Not yet</>}
              {highlight.includes(b.id) && <span className="font-medium"> · new</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
