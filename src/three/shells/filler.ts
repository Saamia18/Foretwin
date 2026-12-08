/**
 * Rotary filler: a carousel of 16 filling stations round a central product bowl, with an
 * infeed and an outfeed star-wheel on the belt line (local z = 0). The bowl wall is glass so
 * the product level shows. Local frame: centre of the machine, slab top y = 0.
 */
import { CylinderGeometry, type BufferGeometry } from 'three';
import { place } from '../geometry/merge';
import { BELT } from '../plantLayout';
import type { Vec3 } from '../types';
import { ball, cyl, rbox, ring, skid, starWheel } from './parts';
import { Buckets, type Shell } from './types';

export const FILLER = {
  stations: 16,
  /** Carousel table radius and the radius the bottles stand at. */
  tableR: 1.02,
  bottleR: 0.86,
  tableY: BELT.height - 0.06,
  /** Valve carrier disc (turns with the table); valves hang below it over the bottles. */
  crownY: 1.3,
  bowl: { r: 0.46, y0: 1.36, h: 0.32 },
  star: { r: 0.27, x: 1.24, pockets: 6 },
} as const;

/** Product inlet: the rotary joint on top of the bowl lid, for routes. */
export const FILLER_PORTS = { in: [0, FILLER.bowl.y0 + FILLER.bowl.h + 0.27, 0] as Vec3 };

function carousel(): BufferGeometry[] {
  const { tableR, bottleR, tableY, stations, crownY } = FILLER;
  const out: BufferGeometry[] = [
    cyl(tableR, 0.07, [0, tableY - 0.035, 0], 'y', 48),
    ring(tableR - 0.02, 0.025, [0, tableY + 0.005, 0], 'y', 48),
    // Valve carrier: one solid disc under the bowl that turns with the table.
    cyl(tableR - 0.04, 0.07, [0, crownY, 0], 'y', 48),
    ring(tableR - 0.05, 0.025, [0, crownY - 0.035, 0], 'y', 48),
    // Four struts tie the carrier to the table so the carousel reads as one rotating body.
    ...[0, 1, 2, 3].map((i) => {
      const a = ((i + 0.5) / 4) * Math.PI * 2;
      return cyl(0.03, crownY - tableY, [Math.cos(a) * 0.5, (crownY + tableY) / 2, Math.sin(a) * 0.5], 'y', 10);
    }),
  ];
  for (let i = 0; i < stations; i++) {
    const a = (i / stations) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    out.push(
      cyl(0.085, 0.03, [c * bottleR, tableY + 0.015, s * bottleR], 'y', 14), // bottle platform
      cyl(0.05, 0.12, [c * bottleR, crownY - 0.095, s * bottleR], 'y', 12), // filling valve
      cyl(0.016, 0.08, [c * bottleR, crownY - 0.19, s * bottleR], 'y', 8), // nozzle
    );
  }
  return out;
}

export function buildFiller(): Shell {
  const { tableY, bowl, star } = FILLER;
  const b = new Buckets();
  b.add('sand', skid(2.7, 2.2, 0.08));
  // Star-wheel drive housings: short stout hubs from the skid up to the belt.
  b.add('sand', ...[-1, 1].map((sx) => cyl(0.11, tableY - 0.08, [sx * star.x, (tableY - 0.08) / 2 + 0.08, 0], 'y', 18)));
  // Pedestal, centre column, bowl floor and lid.
  b.add(
    'body',
    rbox(1.5, tableY - 0.1, 1.5, [0, (tableY - 0.1) / 2 + 0.06, 0], 0.18),
    cyl(0.16, bowl.y0 - tableY, [0, (bowl.y0 + tableY) / 2, 0], 'y', 20),
    cyl(bowl.r + 0.02, 0.05, [0, bowl.y0, 0], 'y', 40),
    cyl(bowl.r + 0.04, 0.05, [0, bowl.y0 + bowl.h + 0.03, 0], 'y', 40),
    ball(0.2, [0, bowl.y0 + bowl.h + 0.05, 0], [1, 0.5, 1]),
    cyl(0.06, 0.18, [0, bowl.y0 + bowl.h + 0.18, 0], 'y', 14),
  );
  b.add('glass', cyl(bowl.r, bowl.h, [0, bowl.y0 + bowl.h / 2 + 0.02, 0], 'y', 40, bowl.r, true));
  const wheel = (dir: number) => ({
    geo: place(starWheel(star.r, star.pockets, 0.05)),
    mat: 'accent' as const,
    pivot: [dir * star.x, tableY + 0.04, 0] as [number, number, number],
    castShadow: true,
  });
  return {
    parts: b.build(),
    keyed: {
      carousel: { geo: new Buckets().add('ivory', ...carousel()).build().ivory!, mat: 'ivory', pivot: [0, 0, 0], castShadow: true },
      starIn: wheel(-1),
      starOut: wheel(1),
      liquid: { geo: place(new CylinderGeometry(bowl.r - 0.03, bowl.r - 0.03, 1, 36).translate(0, 0.5, 0)), mat: 'product', pivot: [0, bowl.y0 + 0.03, 0] },
    },
    puck: [0.22, bowl.y0 + bowl.h + 0.08, 0.3],
    level: { key: 'liquid', height: bowl.h - 0.04, edge: 'in' },
    stations: FILLER.stations,
  };
}
