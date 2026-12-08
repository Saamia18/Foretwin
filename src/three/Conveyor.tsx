/**
 * Bottle conveyor from the filler outfeed to the packer infeed: side frames, legs, end rollers,
 * guide rails on each accumulation segment, and the drive shaft from the conveyor drive. The belt
 * texture scrolls at the conveyor drive's throughput (damped), so a stopped drive stops the belt.
 */
import { useMemo, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, DataTexture, RepeatWrapping, RGBAFormat } from 'three';
import { ROLES } from '../sim/graph';
import { mergeParts } from './geometry/merge';
import { clay, sharedMaterials } from './materials';
import { CLAY } from './palette';
import { BOTTLE_SEGMENTS, CONVEYOR } from './plantLayout';
import { world } from './routes';
import { box, cyl, rbox } from './shells/parts';
import { DRIVE_PORTS } from './shells/conveyorDrive';
import { windSpeed, type BeltMotion } from './process/motion';
import type { MachineVisuals } from './types';

const LEN = CONVEYOR.x1 - CONVEYOR.x0;
const CX = (CONVEYOR.x0 + CONVEYOR.x1) / 2;
const Y = CONVEYOR.height;
const Z = CONVEYOR.z;
const HALF = CONVEYOR.width / 2;
const SLAT = 0.16;
/** Belt speed in scene units per second at full throughput. */
export const BELT_SPEED = 0.45;

/** Belt slats: a 32 x 4 texture with a darker line at one end of each slat. */
function slatTexture(): DataTexture {
  const w = 32;
  const h = 4;
  const data = new Uint8Array(w * h * 4);
  for (let x = 0; x < w; x++) {
    const v = x < 3 ? 190 : 255;
    for (let y = 0; y < h; y++) data.set([v, v, v, 255], (y * w + x) * 4);
  }
  const t = new DataTexture(data, w, h, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(LEN / SLAT, 1);
  t.needsUpdate = true;
  return t;
}

function buildFrame() {
  const legs = [];
  const n = Math.max(2, Math.round(LEN / 1.1));
  for (let i = 0; i <= n; i++) {
    const x = CONVEYOR.x0 + 0.15 + (i * (LEN - 0.3)) / n;
    for (const s of [-1, 1]) legs.push(box(0.05, Y - 0.08, 0.05, [x, (Y - 0.08) / 2, Z + s * (HALF + 0.01)]));
  }
  const rails = mergeParts([-1, 1].map((s) => rbox(LEN + 0.12, 0.09, 0.05, [CX, Y - 0.025, Z + s * (HALF + 0.04)], 0.02)));
  // Guide rails along each accumulation segment, just above the bottles' shoulders.
  const guides = BOTTLE_SEGMENTS.flatMap((seg) =>
    [-1, 1].flatMap((s) => {
      const z = Z + s * (HALF + 0.02);
      return [box(seg.x1 - seg.x0, 0.02, 0.02, [(seg.x0 + seg.x1) / 2, Y + 0.24, z]), ...[seg.x0 + 0.05, seg.x1 - 0.05].map((x) => box(0.02, 0.22, 0.02, [x, Y + 0.13, z]))];
    }),
  );
  // Drive: shaft from the conveyor drive back under the belt to a drive drum.
  const shaft = world(ROLES.carrier, DRIVE_PORTS.shaft);
  const metal = mergeParts([
    ...legs,
    ...guides,
    ...[CONVEYOR.x0, CONVEYOR.x1].map((x) => cyl(0.05, CONVEYOR.width, [x, Y - 0.04, Z], 'z', 18)),
    cyl(0.035, shaft[2] - Z, [shaft[0], shaft[1], (shaft[2] + Z) / 2], 'z', 12),
    cyl(0.07, CONVEYOR.width - 0.06, [shaft[0], Y - 0.12, Z], 'z', 18),
    box(0.05, Y - 0.12 - shaft[1] + 0.05, 0.05, [shaft[0], (Y - 0.12 + shaft[1]) / 2, Z + HALF - 0.04]),
  ]);
  return { rails, metal, belt: new BoxGeometry(LEN, 0.03, CONVEYOR.width - 0.02) };
}

export function Conveyor({ machines, belt: motion, reduced }: { machines: MutableRefObject<MachineVisuals>; belt: MutableRefObject<BeltMotion>; reduced: boolean }) {
  const geo = useMemo(buildFrame, []);
  const belt = useMemo(() => {
    const m = clay(CLAY.belt, 0.92);
    m.map = slatTexture();
    return m;
  }, []);
  const s = sharedMaterials();

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const drive = machines.current[ROLES.carrier];
    // Winds down (and up) over about a second rather than cutting instantly. The bottle system reads
    // the same travel, so bottles move exactly with the belt slats.
    const m = motion.current;
    m.speed = windSpeed(m.speed, BELT_SPEED * Math.min(1, Math.max(0, drive.throughput)), dt, reduced);
    m.travel += m.speed * dt;
    if (belt.map) belt.map.offset.x = -m.travel / SLAT;
  });

  return (
    <group name="conveyor">
      <mesh geometry={geo.rails} material={s.sandDeep} castShadow receiveShadow />
      <mesh geometry={geo.metal} material={s.metal} castShadow />
      <mesh geometry={geo.belt} material={belt} position={[CX, Y - 0.005, Z]} receiveShadow />
    </group>
  );
}
