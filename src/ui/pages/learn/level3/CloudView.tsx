import { CLOUD_LABELS, type Cut } from '../../../../learn/levels/anomalyData';
import { cloudData, useLevel3 } from './store';

/** Indices still on the target's side after the given cuts. */
export function remainingAfter(points: readonly (readonly number[])[], target: number, cuts: readonly Cut[]): number[] {
  let idx = points.map((_, i) => i);
  for (const c of cuts) {
    const left = points[target]![c.dim]! <= c.value;
    idx = idx.filter((i) => (points[i]![c.dim]! <= c.value) === left);
  }
  return idx;
}

function project([x, y, z]: readonly number[], a: number): [number, number, number] {
  const px = x! * Math.cos(a) + z! * Math.sin(a);
  const depth = -x! * Math.sin(a) + z! * Math.cos(a);
  return [px, -(y! * 0.85) + depth * 0.25, depth];
}

/** The window cloud: three features, orthographic with a slight tilt. Shape and text mark ground truth, not colour alone. */
export function CloudView({ isolating }: { isolating: boolean }) {
  const { angle, selected, target, cuts, shown, select, setTarget } = useLevel3();
  const { windows, norm } = cloudData();
  const live = isolating && target !== null ? new Set(remainingAfter(norm, target, cuts.slice(0, shown))) : null;
  const pts = norm.map((p, i) => ({ i, p: project(p, angle) })).sort((a, b) => a.p[2] - b.p[2]);
  const axes = [0, 1, 2].map((d) => { const e = [-1, -1, -1]; e[d] = 1.15; return { d, a: project([-1, -1, -1], angle), b: project(e, angle) }; });
  return (
    <div className="flex h-full flex-col rounded-card border border-line bg-panel p-3">
      <svg viewBox="-1.6 -1.6 3.2 3.2" className="min-h-0 w-full flex-1" role="group" aria-label={`Cloud of ${windows.length} windows by ${CLOUD_LABELS.join(', ')}`}>
        {axes.map(({ d, a, b }) => (
          <g key={d}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#9A917E" strokeWidth="0.01" />
            <text x={b[0]} y={b[1]} fontSize="0.09" fill="#6F6757" textAnchor="middle" dy="-0.04">{CLOUD_LABELS[d]}</text>
          </g>
        ))}
        {pts.map(({ i, p }) => {
          const w = windows[i]!;
          const r = 0.035 + (p[2] + 1.5) * 0.006;
          const faded = live && !live.has(i);
          const ring = i === selected || i === target;
          const common = {
            onClick: () => (isolating ? setTarget(i) : select(i)),
            opacity: faded ? 0.15 : 0.9,
            stroke: ring ? '#2E2A24' : '#FFFBF2',
            strokeWidth: ring ? 0.02 : 0.008,
            className: 'cursor-pointer',
          };
          return w.anomalous
            ? <rect key={i} x={p[0] - r} y={p[1] - r} width={r * 2} height={r * 2} transform={`rotate(45 ${p[0]} ${p[1]})`} fill="#C8643B" {...common}><title>Degrading window</title></rect>
            : <circle key={i} cx={p[0]} cy={p[1]} r={r} fill="#4F6D7A" {...common}><title>Healthy window</title></circle>;
        })}
      </svg>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span><span aria-hidden className="mr-1 inline-block h-2.5 w-2.5 rounded-pill bg-[#4F6D7A] align-middle" />Circle: healthy window</span>
        <span><span aria-hidden className="mr-1 inline-block h-2.5 w-2.5 rotate-45 bg-crit align-middle" />Diamond: degrading (ground truth)</span>
        {live && <span>Faded: already cut away</span>}
      </p>
    </div>
  );
}
