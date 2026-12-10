import { Check, ClipboardCheck, Clock, Lock, Play, type LucideIcon } from 'lucide-react';
import { useProgress } from '../../../learn/progress';
import { LEARN_HASH, levelHash } from '../../../learn/routes';
import { BUILT_LEVELS, trailNodes, type NodeStatus } from '../../../learn/trail';
import { Card } from '../../components/Card';
import { cx } from '../../cx';
import { useShift } from './shiftStore';

const STYLE: Record<NodeStatus, { icon: LucideIcon; fill: string; stroke: string; text: string }> = {
  done: { icon: Check, fill: '#E8EDDD', stroke: '#8A9A6B', text: 'text-ok-ink' },
  available: { icon: Play, fill: '#FFFBF2', stroke: '#C8643B', text: 'text-ink' },
  locked: { icon: Lock, fill: '#FAF4E6', stroke: '#9A917E', text: 'text-muted' },
  soon: { icon: Clock, fill: '#FAF4E6', stroke: '#E3D8C0', text: 'text-muted' },
};

/** Node centres along the winding path (viewBox 0 0 700 220); the 7th is the assessment. */
const POS: readonly [number, number][] = [[60, 160], [150, 70], [250, 150], [350, 60], [450, 150], [550, 70], [645, 140]];
const PATH = 'M60 160 C100 160 110 70 150 70 S210 150 250 150 S310 60 350 60 S410 150 450 150 S510 70 550 70 S610 140 645 140';

function soonText(ns: number[]): string {
  if (!ns.length) return '';
  return ns.length === 1 ? `Level ${ns[0]} is coming soon.` : `Levels ${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]} are coming soon.`;
}

export function TrailMap() {
  const completed = useProgress((s) => s.progress.levels);
  const start = useShift((s) => s.brief);
  const nodes = trailNodes(completed);
  const built = (BUILT_LEVELS as readonly number[]).filter((n) => completed.includes(n)).length;
  return (
    <Card data-tour="trail" data-demo="trail" eyebrow="Levels" title="The trail">
      <p className="mb-3 text-sm text-muted">
        <span className="num text-ink">{built}</span> of {BUILT_LEVELS.length} available levels completed. {soonText(nodes.filter((x) => x.status === 'soon').map((x) => x.n))}
      </p>
      {/* Wide screens: the winding trail. */}
      <svg viewBox="0 0 700 220" className="hidden w-full sm:block" role="list" aria-label="Training levels">
        <path d={PATH} fill="none" stroke="#E3D8C0" strokeWidth="6" strokeLinecap="round" strokeDasharray="2 12" />
        {nodes.map((node, i) => {
          const [x, y] = POS[i]!;
          const st = STYLE[node.status];
          const open = node.status === 'available' || node.status === 'done';
          const body = (
            <g>
              <circle cx={x} cy={y} r="24" fill={st.fill} stroke={st.stroke} strokeWidth="2.5" strokeDasharray={node.status === 'soon' ? '4 4' : undefined} />
              <text x={x} y={y + 5} textAnchor="middle" className="fill-ink font-mono text-[15px]">{node.n}</text>
              <text x={x} y={y + 44} textAnchor="middle" className={cx('text-[13px]', open ? 'fill-ink' : 'fill-muted')}>{node.title}</text>
              <text x={x} y={y + 60} textAnchor="middle" className="fill-muted text-[11px]">{node.note}</text>
            </g>
          );
          return (
            <g key={node.n} role="listitem">
              {open ? (
                <a href={levelHash(node.n)} aria-label={`Level ${node.n}, ${node.title}: ${node.note}`} className="focus:outline-none [&:focus-visible>g>circle:first-child]:stroke-ink">{body}</a>
              ) : (
                <g aria-label={`Level ${node.n}, ${node.title}: ${node.note}`}>{body}</g>
              )}
            </g>
          );
        })}
        <g role="listitem">
          <a href={LEARN_HASH} onClick={(e) => { e.preventDefault(); start(); }} aria-label="Shift Manager assessment: open the briefing" className="focus:outline-none">
            <rect x={POS[6]![0] - 26} y={POS[6]![1] - 26} width="52" height="52" rx="14" fill="#FFFBF2" stroke="#2E2A24" strokeWidth="2" />
            <text x={POS[6]![0]} y={POS[6]![1] + 5} textAnchor="middle" className="fill-ink text-[13px]">Shift</text>
            <text x={POS[6]![0]} y={POS[6]![1] + 46} textAnchor="middle" className="fill-ink text-[13px]">Assessment</text>
          </a>
        </g>
      </svg>
      {/* Phones: the same nodes as a list. */}
      <ol className="space-y-2 sm:hidden">
        {nodes.map((node) => {
          const st = STYLE[node.status];
          const Icon = st.icon;
          const open = node.status === 'available' || node.status === 'done';
          const inner = (
            <>
              <span className="num flex h-8 w-8 shrink-0 items-center justify-center rounded-pill border border-line bg-panel text-xs">{node.n}</span>
              <span className="min-w-0 flex-1 text-sm text-ink">{node.title}</span>
              <span className={cx('inline-flex items-center gap-1 text-xs', st.text)}><Icon aria-hidden className="h-3.5 w-3.5" />{node.note}</span>
            </>
          );
          return (
            <li key={node.n}>
              {open ? (
                <a href={levelHash(node.n)} className="flex items-center gap-3 rounded-card border border-line bg-inset px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">{inner}</a>
              ) : (
                <div className={cx('flex items-center gap-3 rounded-card border border-line px-3 py-2', node.status === 'soon' ? 'border-dashed' : 'bg-inset')}>{inner}</div>
              )}
            </li>
          );
        })}
        <li>
          <button type="button" onClick={start} className="flex w-full items-center gap-3 rounded-card border border-ink/40 bg-panel px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
            <ClipboardCheck aria-hidden className="h-5 w-5 text-muted" />
            <span className="flex-1 text-sm text-ink">Shift Manager assessment</span>
            <span className="text-xs text-muted">Start</span>
          </button>
        </li>
      </ol>
    </Card>
  );
}
