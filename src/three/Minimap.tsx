/**
 * Top-down SVG minimap. Clicking (or Enter/Space on) a machine flies the camera there;
 * clicking the slab returns to the overview. The view marker updates outside React.
 */
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { MACHINES } from '../sim/config';
import { MACHINE_IDS, type MachineId } from '../sim/types';
import { STATUS } from '../ui/components/status';
import { cx } from '../ui/cx';
import { CONVEYOR, MACHINES_LAYOUT, SLAB } from './layout';
import { PROCESS } from './palette';
import { ROUTES, type RouteKind } from './routes';
import { focus, onCamera, useSceneStore } from './sceneStore';
import type { MachineVisuals, SceneStatus } from './types';

const PAD = 0.3;
/** Machine boxes are drawn at least this big so the ids fit. */
const MIN_BOX = { w: 1.5, d: 1.0 };
const VB = `${-SLAB.w / 2 - PAD} ${-SLAB.d / 2 - PAD} ${SLAB.w + PAD * 2} ${SLAB.d + PAD * 2}`;

const ROUTE_COLOR: Record<RouteKind, string> = { product: PROCESS.product, chilled: PROCESS.chilled, air: PROCESS.air };
/** Pipe routes projected onto the slab (x, z), one SVG path each. */
const ROUTE_PATHS = ROUTES.flatMap((r) =>
  r.paths.map((pts) => ({ kind: r.kind, d: pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)} ${p[2].toFixed(2)}`).join(' ') })),
);

const SHAPE: Record<SceneStatus, string> = {
  normal: 'fill-ok-tint stroke-ok',
  watch: 'fill-panel stroke-warn [stroke-dasharray:0.25_0.18]',
  warning: 'fill-warn-tint stroke-warn',
  critical: 'fill-crit-tint stroke-crit',
  stopped: 'fill-inset stroke-faint',
};

export function Minimap({ machines, className }: { machines: MachineVisuals; className?: string }) {
  const marker = useRef<SVGGElement>(null);
  const view = useSceneStore((s) => s.view);

  useEffect(
    () =>
      onCamera(({ x, z, yaw }) => {
        marker.current?.setAttribute('transform', `translate(${x.toFixed(2)} ${z.toFixed(2)}) rotate(${((yaw * 180) / Math.PI).toFixed(1)})`);
      }),
    [],
  );

  const onKey = (e: KeyboardEvent, id: MachineId) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      focus(id);
    }
  };

  return (
    <div className={cx('rounded-card border border-line bg-panel/90 p-1.5 shadow-soft backdrop-blur-sm', className)}>
      <svg viewBox={VB} className="block h-auto w-full" role="group" aria-label="Minimap of the plant. Select a machine to fly the camera to it.">
        <rect
          x={-SLAB.w / 2}
          y={-SLAB.d / 2}
          width={SLAB.w}
          height={SLAB.d}
          rx={SLAB.radius}
          className="cursor-pointer fill-inset stroke-line"
          strokeWidth={0.08}
          onClick={() => focus('overview')}
        />
        <rect x={CONVEYOR.x0} y={CONVEYOR.z - 0.22} width={CONVEYOR.x1 - CONVEYOR.x0} height={0.44} rx={0.22} className="pointer-events-none fill-line" />
        {ROUTE_PATHS.map((r, i) => (
          <path key={i} d={r.d} fill="none" stroke={ROUTE_COLOR[r.kind]} strokeWidth={r.kind === 'air' ? 0.12 : 0.16} strokeLinejoin="round" className="pointer-events-none" />
        ))}
        <g ref={marker} className="pointer-events-none">
          <path d="M0 0 L-0.7 -1.5 A1.65 1.65 0 0 1 0.7 -1.5 Z" className="fill-ink/15" />
          <circle r={0.2} className="fill-ink/70" />
        </g>
        {MACHINE_IDS.map((id) => {
          const m = MACHINES_LAYOUT[id];
          const w = Math.max(MIN_BOX.w, m.size[0]);
          const d = Math.max(MIN_BOX.d, m.size[2]);
          const status = machines[id].status;
          const selected = view === id;
          return (
            <g
              key={id}
              role="button"
              tabIndex={0}
              aria-label={`${id} ${MACHINES[id].name}, ${STATUS[status].label}. Fly the camera here.`}
              aria-pressed={selected}
              onClick={() => focus(id)}
              onKeyDown={(e) => onKey(e, id)}
              className="group cursor-pointer outline-none"
            >
              <rect
                x={m.pos[0] - w / 2}
                y={m.pos[1] - d / 2}
                width={w}
                height={d}
                rx={0.35}
                strokeWidth={selected || status === 'critical' ? 0.16 : 0.1}
                className={cx(SHAPE[status], 'transition-[stroke-width] group-hover:[stroke-width:0.18] group-focus-visible:stroke-ink group-focus-visible:[stroke-width:0.2]')}
              />
              <text x={m.pos[0]} y={m.pos[1] + 0.28} textAnchor="middle" className="pointer-events-none fill-ink font-mono" fontSize={0.8} fontWeight={600}>
                {id}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
