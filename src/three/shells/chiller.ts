/**
 * Chiller: a cabinet with front louvres, a condenser fan under a top guard, and the refrigerant
 * compressor dome. In front of it, on the product pipe, the plate heat exchanger: a frost-tinted
 * plate pack (keyed, own material) between two sand end plates on tie rods. The chilled-water
 * loop between the cabinet and the exchanger is drawn by the pipes from CHILLER_PORTS.
 */
import { HX_LOCAL } from '../plantLayout';
import type { Vec3 } from '../types';
import { ball, box, cyl, fanRotor, flange, grille, rbox, skid } from './parts';
import { Buckets, type Shell } from './types';

const CAB = { w: 2.3, h: 1.22, d: 1.5, z: -0.6, y0: 0.08 } as const;
const FAN = { r: 0.44, x: -0.5, y: CAB.y0 + CAB.h + 0.1 } as const;
const HX = { y: 0.78, w: 0.5, h: 0.6, d: 0.38, plate: 0.09 } as const;
const hz = HX_LOCAL[2];

/** Pipe ends in the local frame, for routes. */
export const CHILLER_PORTS = {
  productIn: [-HX.w / 2 - HX.plate - 0.08, HX.y + 0.16, hz] as Vec3,
  productOut: [HX.w / 2 + HX.plate + 0.08, HX.y + 0.16, hz] as Vec3,
  /** Chilled water: supply leaves the cabinet low and enters the exchanger; return goes back high. */
  cabinetSupply: [-0.2, 0.5, CAB.z + CAB.d / 2] as Vec3,
  cabinetReturn: [0.2, 0.95, CAB.z + CAB.d / 2] as Vec3,
  hxSupply: [-0.12, HX.y - 0.16, hz - HX.d / 2] as Vec3,
  hxReturn: [0.12, HX.y + 0.16, hz - HX.d / 2] as Vec3,
};

export function buildChiller(): Shell {
  const b = new Buckets();
  const cabY = CAB.y0 + CAB.h / 2;
  b.add('body', rbox(CAB.w, CAB.h, CAB.d, [0, cabY, CAB.z], 0.1));
  b.add(
    'sand',
    skid(2.45, 1.7, CAB.y0, [0, 0, CAB.z]),
    cyl(FAN.r + 0.05, 0.16, [FAN.x, FAN.y - 0.02, CAB.z], 'y', 40, FAN.r + 0.05, true),
    // Exchanger frame: end plates and feet.
    ...[-1, 1].map((s) => rbox(HX.plate, HX.h + 0.2, HX.d + 0.1, [s * (HX.w / 2 + HX.plate / 2), HX.y, hz], 0.03)),
    rbox(HX.w + HX.plate * 2 + 0.2, 0.06, HX.d + 0.2, [0, 0.03, hz], 0.02),
    ...[-1, 1].map((s) => rbox(0.1, HX.y - HX.h / 2 - 0.1, 0.3, [s * (HX.w / 2 + HX.plate / 2), (HX.y - HX.h / 2 - 0.1) / 2 + 0.06, hz], 0.02)),
  );
  // Louvres on the cabinet front, fan guard, compressor dome.
  const front = CAB.z + CAB.d / 2;
  const louvres = Array.from({ length: 6 }, (_, i) => box(1.0, 0.035, 0.03, [-0.45, CAB.y0 + 0.28 + i * 0.13, front + 0.01], [0.5, 0, 0]));
  b.add('dark', ...louvres, ...grille(FAN.r, [FAN.x, FAN.y + 0.07, CAB.z], 4, 0.012));
  // Tie rods across the plate pack, product and chilled-water nozzles, refrigerant lines.
  const tie = HX.w + HX.plate * 2 + 0.12;
  b.add(
    'metal',
    ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sy, sz]) => cyl(0.018, tie, [0, HX.y + sy! * (HX.h / 2 + 0.05), hz + sz! * (HX.d / 2 + 0.02)], 'x', 8)),
    ...[CHILLER_PORTS.productIn, CHILLER_PORTS.productOut].flatMap((p) => [cyl(0.05, 0.12, [p[0] - Math.sign(p[0]) * 0.02, p[1], p[2]], 'x', 14), flange(0.05, p, 'x')]),
    ...[CHILLER_PORTS.cabinetSupply, CHILLER_PORTS.cabinetReturn].map((p) => flange(0.045, p, 'z')),
    cyl(0.03, 0.5, [0.95, CAB.y0 + CAB.h + 0.1, CAB.z - 0.1], 'x', 10),
    // Refrigerant compressor dome.
    ball(0.3, [0.55, CAB.y0 + CAB.h, CAB.z - 0.1], [1, 1.1, 1]),
  );
  // Plate pack: a stack of thin plates, frost-tinted while the chiller runs.
  const plates = Array.from({ length: 9 }, (_, i) => rbox(0.044, HX.h, HX.d, [-HX.w / 2 + 0.03 + i * ((HX.w - 0.06) / 8), 0, 0], 0.012));
  return {
    parts: b.build(),
    keyed: {
      fan: { geo: new Buckets().add('ivory', ...fanRotor(FAN.r - 0.04, 5)).build().ivory!, mat: 'ivory', pivot: [FAN.x, FAN.y, CAB.z] },
      hx: { geo: new Buckets().add('frost', ...plates).build().frost!, mat: 'frost', pivot: [0, HX.y, hz], castShadow: true },
    },
    puck: [0.75, CAB.y0 + CAB.h, front - 0.25],
  };
}
