/**
 * Machine labels: drei Html anchored above each machine with a thin leader line.
 * About 10 times a second the labels are measured, stacked so they never overlap,
 * and faded with camera distance. Styles are written through refs (no re-render).
 */
import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { Vector3 } from 'three';
import { MACHINES } from '../sim/config';
import { MACHINE_IDS, type MachineId } from '../sim/types';
import { StatusBadge } from '../ui/components/StatusBadge';
import { STATUS } from '../ui/components/status';
import { layoutLabels, type LabelBox } from './labelLayout';
import { MACHINES_LAYOUT } from './layout';
import { focus, useSceneStore } from './sceneStore';
import type { MachineVisuals } from './types';

const LEADER = 18;
const GAP = 6;

function anchor(id: MachineId): [number, number, number] {
  const m = MACHINES_LAYOUT[id];
  return [m.pos[0], m.size[1] + 0.2, m.pos[1]];
}

export function Labels({ machines }: { machines: MachineVisuals }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const view = useSceneStore((s) => s.view);
  const refs = useRef<Partial<Record<MachineId, { wrap: HTMLDivElement | null; box: HTMLButtonElement | null; leader: HTMLDivElement | null }>>>({});
  const last = useRef(0);
  const v = useRef(new Vector3());
  const compact = size.width < 560;
  const tiny = size.width < 420;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (t - last.current < 0.1) return;
    last.current = t;
    const boxes: LabelBox[] = [];
    for (const id of MACHINE_IDS) {
      const r = refs.current[id];
      if (!r?.box || !r.wrap) continue;
      v.current.set(...anchor(id));
      const dist = camera.position.distanceTo(v.current);
      v.current.project(camera);
      const x = ((v.current.x + 1) / 2) * size.width;
      const y = ((1 - v.current.y) / 2) * size.height;
      // Hide labels whose machine is behind the camera or off screen; they would only peek in at the edges.
      const half = r.box.offsetWidth / 2;
      const visible = v.current.z < 1 && x > half * 0.5 && x < size.width - half * 0.5 && y > 0 && y < size.height;
      r.wrap.style.visibility = visible ? 'visible' : 'hidden';
      if (!visible) continue;
      boxes.push({ id, x, y: y - LEADER, w: r.box.offsetWidth, h: r.box.offsetHeight });
      // Fade with distance; in a close-up, other machines' labels step back.
      const far = Math.min(1, Math.max(0, (dist - 26) / 20));
      const dim = view !== 'overview' && view !== 'top' && view !== id ? 0.45 : 1;
      r.wrap.style.opacity = String((1 - 0.6 * far) * dim);
    }
    const levels = layoutLabels(boxes, GAP, 4, 6);
    for (const b of boxes) {
      const leader = refs.current[b.id as MachineId]?.leader;
      if (leader) leader.style.height = `${LEADER + (levels[b.id] ?? 0) * (b.h + GAP)}px`;
    }
  });

  return (
    <>
      {MACHINE_IDS.map((id) => {
        const status = machines[id].status;
        return (
          <Html key={id} position={anchor(id)} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
            <div
              ref={(el) => {
                (refs.current[id] ??= { wrap: null, box: null, leader: null }).wrap = el;
              }}
              className="flex -translate-x-1/2 -translate-y-full flex-col items-center transition-opacity duration-300"
            >
              <button
                ref={(el) => {
                  (refs.current[id] ??= { wrap: null, box: null, leader: null }).box = el;
                }}
                type="button"
                onClick={() => focus(id)}
                aria-label={`${id} ${MACHINES[id].name}, ${STATUS[status].label}. Fly the camera here.`}
                className="pointer-events-auto flex items-center gap-1.5 whitespace-nowrap rounded-pill border border-line bg-panel/95 py-1 pl-2.5 pr-1 text-xs shadow-soft transition duration-200 ease-out hover:-translate-y-0.5"
              >
                <span className="font-mono font-medium text-ink">{id}</span>
                {!compact && <span className="text-muted">{MACHINES_LAYOUT[id].short}</span>}
                <StatusBadge level={status} size="sm" iconOnly={tiny} className="h-5 px-1.5" />
              </button>
              <div
                ref={(el) => {
                  (refs.current[id] ??= { wrap: null, box: null, leader: null }).leader = el;
                }}
                className="w-px bg-ink/35"
                style={{ height: LEADER }}
              />
              <div className="h-1.5 w-1.5 rounded-pill bg-ink/50" />
            </div>
          </Html>
        );
      })}
    </>
  );
}
