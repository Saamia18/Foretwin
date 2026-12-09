/**
 * Machine labels: drei Html anchored above each machine with a thin leader line.
 * Compact by default (id, short name, status badge); the run state shows in words when the
 * machine is not running. About 10 times a second the labels are measured, stacked so they
 * never overlap (layoutLabels), and faded with distance. Styles are written through refs.
 */
import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { Vector3 } from 'three';
import { MACHINES } from '../sim/config';
import { MACHINE_IDS, type MachineId, type RunState } from '../sim/types';
import { StatusBadge } from '../ui/components/StatusBadge';
import { STATUS } from '../ui/components/status';
import { clampShift, hiddenByOverlap, layoutLabels, type LabelBox } from './labelLayout';
import { zoneMachines } from './layout';
import { MACHINES_LAYOUT } from './plantLayout';
import { useSceneStore } from './sceneStore';
import { ZONE_VIEWS, type MachineVisuals, type SceneStatus, type ZoneView } from './types';

/** Which label wins when two cannot both be shown. */
const URGENCY: Record<SceneStatus, number> = { critical: 5, warning: 4, stopped: 3, watch: 2, normal: 1 };

const LEADER = 16;
const GAP = 5;
/** Labels never stack up into the scene controls along the top of the canvas (top-3 + h-9 + a little). */
const CONTROLS_BAND = 54;

export const RUN_STATE_LABEL: Record<RunState, string> = {
  running: 'Running',
  starved: 'Starved',
  blocked: 'Blocked',
  tripped: 'Tripped',
  failed: 'Failed',
};

function anchor(id: MachineId): [number, number, number] {
  const m = MACHINES_LAYOUT[id];
  return [m.pos[0], m.size[1] + 0.15, m.pos[1]];
}

type Refs = { wrap: HTMLDivElement | null; box: HTMLButtonElement | null; leader: HTMLDivElement | null };

export function Labels({ machines }: { machines: MachineVisuals }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const view = useSceneStore((s) => s.view);
  const refs = useRef<Partial<Record<MachineId, Refs>>>({});
  const last = useRef(0);
  const v = useRef(new Vector3());
  const compact = size.width < 640;
  const inFocus = (id: MachineId) =>
    view === 'overview' || view === 'top' || view === id || (view in ZONE_VIEWS && zoneMachines(view as ZoneView).includes(id));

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
      // Keep the label inside the canvas; the leader stays on the machine.
      const shift = clampShift(x, r.box.offsetWidth, size.width);
      r.box.style.left = `${shift}px`;
      boxes.push({ id, x: x + shift, y: y - LEADER, w: r.box.offsetWidth, h: r.box.offsetHeight });
      // Fade with distance; in a close-up or zone view, other machines' labels step back.
      const far = Math.min(1, Math.max(0, (dist - 34) / 24));
      r.wrap.style.opacity = String((1 - 0.6 * far) * (inFocus(id) ? 1 : 0.4));
    }
    const levels = layoutLabels(boxes, GAP, 4, CONTROLS_BAND);
    // Where stacking ran out of room, the less urgent label steps aside (its LED and ring still show).
    const urgency = (id: string) => {
      const m = machines[id as MachineId];
      return URGENCY[m.status] + (m.runState === 'running' ? 0 : 0.5) + (view === id ? 10 : 0);
    };
    const hidden = hiddenByOverlap(boxes, levels, GAP, urgency);
    for (const b of boxes) {
      const r = refs.current[b.id as MachineId];
      if (r?.leader) r.leader.style.height = `${LEADER + (levels[b.id] ?? 0) * (b.h + GAP)}px`;
      if (r?.wrap && hidden.has(b.id)) r.wrap.style.visibility = 'hidden';
    }
  });

  return (
    <>
      {MACHINE_IDS.map((id) => {
        const { status, runState } = machines[id];
        const notRunning = runState !== 'running';
        const set = (k: keyof Refs) => (el: HTMLDivElement | HTMLButtonElement | null) => {
          ((refs.current[id] ??= { wrap: null, box: null, leader: null }) as Record<keyof Refs, unknown>)[k] = el;
        };
        return (
          <Html key={id} position={anchor(id)} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
            <div ref={set('wrap')} className="flex -translate-x-1/2 -translate-y-full flex-col items-center transition-opacity duration-300">
              <button
                ref={set('box')}
                type="button"
                onClick={() => useSceneStore.getState().select(id, { card: true, fly: true })}
                aria-label={`${id} ${MACHINES[id].name}, ${STATUS[status].label}${notRunning ? `, ${RUN_STATE_LABEL[runState]}` : ''}. Open its actions and fly the camera here.`}
                className="pointer-events-auto relative flex items-center gap-1.5 whitespace-nowrap rounded-pill border border-line bg-panel/95 py-0.5 pl-2 pr-0.5 text-xs shadow-soft transition duration-200 ease-out hover:-translate-y-0.5"
              >
                <span className="font-mono font-medium text-ink">{id}</span>
                {!compact && <span className="text-muted">{MACHINES[id].short}</span>}
                {notRunning && (
                  <span className="rounded-pill border border-line bg-inset px-1.5 py-px text-[11px] font-medium text-ink">{RUN_STATE_LABEL[runState]}</span>
                )}
                <StatusBadge level={status} size="sm" iconOnly={compact} className="h-5 px-1.5" />
              </button>
              <div ref={set('leader')} className="w-px bg-ink/35" style={{ height: LEADER }} />
              <div className="h-1.5 w-1.5 rounded-pill bg-ink/50" />
            </div>
          </Html>
        );
      })}
    </>
  );
}
