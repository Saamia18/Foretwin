/**
 * One machine on the diorama, from its type's shell: one mesh per static material group,
 * one group per keyed part (moving or animatable later), and the status glow ring.
 * Geometry is built once per type; per frame only transforms and colours change.
 */
import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { PlaneGeometry, type Group, type MeshBasicMaterial } from 'three';
import { MACHINES } from '../../sim/config';
import { inboundMaterial, outboundMaterial } from '../../sim/graph';
import type { MachineId } from '../../sim/types';
import { ownMaterials, resolveMaterial, xrayGlassMaterial } from '../materials';
import { MACHINES_LAYOUT } from '../plantLayout';
import { useSceneStore } from '../sceneStore';
import { shellFor, type MatKey } from '../shells';
import type { MachineMotion } from '../process/MotionDriver';
import type { EdgeVisuals, MachineVisuals, PlantVisual } from '../types';
import { ANIMATORS } from './animators';
import { useMachineFx } from './useMachineFx';

const ringGeo = new PlaneGeometry(1, 1);

/** Soft status glow ring on the slab around a machine. */
function GlowRing({ size, material }: { size: number; material: MeshBasicMaterial }) {
  return <mesh geometry={ringGeo} material={material} scale={[size, size, 1]} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]} renderOrder={2} />;
}

const NO_SHADOW: ReadonlySet<MatKey> = new Set(['glass', 'product']);
/** Shell materials that turn translucent under X-ray; process materials (product, frost, labels...) stay. */
const XRAY_SHELL: ReadonlySet<MatKey> = new Set(['body', 'ivory', 'sand', 'sandDeep', 'accent', 'dark', 'metal']);

export interface MachineProps {
  id: MachineId;
  machines: MutableRefObject<MachineVisuals>;
  edges: MutableRefObject<EdgeVisuals>;
  plant: MutableRefObject<PlantVisual>;
  motion: MutableRefObject<MachineMotion>;
  reduced: boolean;
}

export function Machine({ id, machines, edges, plant, motion, reduced }: MachineProps) {
  const shell = shellFor(MACHINES[id].type);
  const fx = useMachineFx(id, machines, reduced);
  const own = useMemo(ownMaterials, []);
  // X-ray applies to the selected machine (or all of them); this re-renders when that changes, never per frame.
  const xray = useSceneStore((s) => s.xray && (s.xrayAll || s.selected === id));
  const keyed = useRef<Record<string, Group | null>>({});
  const mem = useRef<Record<string, number>>({});
  const animate = ANIMATORS[MACHINES[id].type];
  const slot = MACHINES_LAYOUT[id];
  const mat = (k: MatKey) => (xray && XRAY_SHELL.has(k) ? xrayGlassMaterial() : resolveMaterial(k, fx.body, own));
  const levelEdge = shell.level ? (shell.level.edge === 'in' ? inboundMaterial(id) : outboundMaterial(id))?.id : undefined;

  useFrame((state, dt) => {
    // Liquid level follows the simulator buffer feeding (or fed by) this machine.
    if (shell.level && levelEdge) {
      const g = keyed.current[shell.level.key];
      const fill = edges.current[levelEdge]?.fill ?? 0;
      if (g) g.scale.y = Math.max(0.001, Math.min(1, fill)) * shell.level.height;
    }
    animate?.({
      keyed: keyed.current, v: machines.current[id], spin: motion.current[id], edges: edges.current, plant: plant.current,
      own, dt: Math.min(dt, 0.1), t: state.clock.elapsedTime, reduced, mem: mem.current,
    });
  });

  return (
    <group
      ref={fx.group}
      position={[slot.pos[0], 0, slot.pos[1]]}
      name={id}
      onClick={(e) => {
        // A drag to orbit the camera is not a click.
        if (e.delta > 6) return;
        e.stopPropagation();
        useSceneStore.getState().select(id, { card: true });
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = '';
      }}
    >
      <GlowRing size={Math.max(slot.size[0], slot.size[2]) * 1.3} material={fx.ring} />
      {(Object.entries(shell.parts) as Array<[MatKey, NonNullable<(typeof shell.parts)[MatKey]>]>).map(([k, geo]) => (
        <mesh
          key={k}
          geometry={geo}
          material={mat(k)}
          castShadow={!NO_SHADOW.has(k) && !(xray && XRAY_SHELL.has(k))}
          receiveShadow={k !== 'glass'}
          renderOrder={k === 'glass' || (xray && XRAY_SHELL.has(k)) ? 3 : 0}
        />
      ))}
      {Object.entries(shell.keyed).map(([k, p]) =>
        p.xrayOnly && !xray ? null : (
          <group
            key={k}
            position={p.pivot}
            ref={(g) => {
              keyed.current[k] = g;
            }}
          >
            <mesh
              geometry={p.geo}
              material={p.xrayOnly ? resolveMaterial(p.mat, fx.body, own) : mat(p.mat)}
              castShadow={!!p.castShadow && !xray}
              receiveShadow={p.mat !== 'glass'}
              renderOrder={xray && XRAY_SHELL.has(p.mat) && !p.xrayOnly ? 3 : 0}
            />
          </group>
        ),
      )}
    </group>
  );
}
