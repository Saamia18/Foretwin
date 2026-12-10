/**
 * X-ray internals of the selected machine, or of every machine in "All" mode. Keyed by machine id,
 * so changing the selection unmounts one set and mounts the next, and switching to or from "All"
 * keeps the machines that stay. Everything per frame is read from refs; no React state changes
 * while it runs.
 */
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, MeshBasicMaterial, MeshStandardMaterial, TorusGeometry, type Group, type Mesh } from 'three';
import { MACHINES } from '../../sim/config';
import { MACHINE_IDS, type MachineId } from '../../sim/types';
import { dampFactor } from '../fly';
import { clay, xrayGlassMaterial } from '../materials';
import { CLAY, PROCESS, statusHex } from '../palette';
import { MACHINES_LAYOUT } from '../plantLayout';
import type { MachineMotion } from '../process/MotionDriver';
import { useSceneStore } from '../sceneStore';
import type { EdgeVisuals, MachineVisuals } from '../types';
import { XRAY, type XrayMat } from './defs';
import { faulted, indicatorOn, levelFill, spinAngle, XRAY_FADE_FROM, XRAY_FADE_RATE, XRAY_OPACITY } from './drive';

const BASE: Record<XrayMat, string> = {
  metal: CLAY.metal, accent: CLAY.terracotta, dark: CLAY.dark, ivory: CLAY.ivory, sandDeep: CLAY.sandDeep,
  chilled: PROCESS.chilled, product: PROCESS.product, air: PROCESS.air,
};

interface Props {
  machines: MutableRefObject<MachineVisuals>;
  edges: MutableRefObject<EdgeVisuals>;
  motion: MutableRefObject<MachineMotion>;
  reduced: boolean;
}

export function XrayLayer(props: Props) {
  const on = useSceneStore((s) => s.xray);
  const all = useSceneStore((s) => s.xrayAll);
  const id = useSceneStore((s) => s.selected);
  if (!on) return null;
  return (
    <>
      <ShellFade key={all ? 'all' : id} reduced={props.reduced} />
      {(all ? MACHINE_IDS : [id]).map((m) => (
        <XrayInternals key={m} id={m} {...props} />
      ))}
    </>
  );
}

/** Fades the shared X-ray shell glass to translucent over about 0.3 s (instantly under reduced motion). */
function ShellFade({ reduced }: { reduced: boolean }) {
  const fade = useRef(XRAY_FADE_FROM);
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    fade.current = reduced ? XRAY_OPACITY : fade.current + (XRAY_OPACITY - fade.current) * dampFactor(XRAY_FADE_RATE, dt);
    xrayGlassMaterial().opacity = fade.current;
  });
  return null;
}

function XrayInternals({ id, machines, edges, motion, reduced }: Props & { id: MachineId }) {
  const def = XRAY[MACHINES[id].type];
  const slot = MACHINES_LAYOUT[id];
  const res = useMemo(() => {
    const crit = new Color(statusHex('critical'));
    return {
      crit,
      parts: def.parts.map((p) => ({ p, geo: p.build(), mat: clay(BASE[p.mat], 0.85) })),
      ringGeo: new TorusGeometry(0.11, 0.022, 8, 24),
      ringMat: new MeshBasicMaterial({ color: statusHex('warning'), transparent: true, opacity: 0.9, depthWrite: false }),
    };
  }, [def]);
  useEffect(
    () => () => {
      for (const { geo, mat } of res.parts) {
        geo.dispose();
        mat.dispose();
      }
      res.ringGeo.dispose();
      res.ringMat.dispose();
    },
    [res],
  );
  const groups = useRef<Array<Group | null>>([]);
  const marks = useRef<Array<Mesh | null>>([]);
  const fills = useRef<number[]>(def.parts.map(() => 0.5));

  useFrame((state) => {
    const v = machines.current[id];
    const phase = motion.current[id].phase;
    const pulse = reduced ? 1 : 0.65 + 0.35 * Math.sin(state.clock.elapsedTime * 6);
    res.parts.forEach(({ p, mat }, i) => {
      const g = groups.current[i];
      if (!g) return;
      const d = p.drive;
      if (d.kind === 'spin') g.rotation[d.axis] = spinAngle(d, phase);
      else if (d.kind === 'level') {
        fills.current[i] = levelFill(d, id, v, edges.current, fills.current[i]!);
        g.scale.y = Math.max(0.001, fills.current[i]! * d.height);
      }
      if (faulted(p, v)) mat.emissive.copy(res.crit).multiplyScalar(0.8 * pulse);
      else mat.emissive.setRGB(0, 0, 0);
    });
    def.indicators.forEach((ind, i) => {
      const m = marks.current[i];
      if (!m) return;
      m.visible = indicatorOn(ind, v);
      m.scale.setScalar(m.visible ? 0.9 + 0.25 * pulse : 1);
    });
  });

  return (
    <group name={`xray-${id}`} position={[slot.pos[0], 0, slot.pos[1]]}>
      {res.parts.map(({ p, geo, mat }, i) => (
        <group
          key={p.key}
          position={p.pivot}
          ref={(g) => {
            groups.current[i] = g;
          }}
        >
          <mesh geometry={geo} material={mat as MeshStandardMaterial} />
        </group>
      ))}
      {def.indicators.map((ind, i) => (
        <mesh
          key={ind.state}
          geometry={res.ringGeo}
          material={res.ringMat}
          position={ind.at}
          rotation={[Math.PI / 2, 0, 0]}
          visible={false}
          renderOrder={4}
          ref={(m) => {
            marks.current[i] = m;
          }}
        />
      ))}
    </group>
  );
}
