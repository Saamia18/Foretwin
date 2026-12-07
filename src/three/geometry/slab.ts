/** The diorama base: a thick rounded slab with a soft bevel, plus a faint grid. */
import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape } from 'three';

export function roundedRectShape(w: number, d: number, r: number): Shape {
  const s = new Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/**
 * Slab whose top face sits at y = 0. Material groups: 0 = top/bottom caps, 1 = sides and bevel.
 */
export function slabGeometry(w: number, d: number, h: number, r: number, bevel = 0.14): ExtrudeGeometry {
  const g = new ExtrudeGeometry(roundedRectShape(w - bevel * 2, d - bevel * 2, Math.max(0.05, r - bevel)), {
    depth: h - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
    curveSegments: 12,
  });
  // Extrude runs along +z; lay it flat and put the top face at y = 0.
  g.rotateX(-Math.PI / 2);
  g.translate(0, -(h - bevel), 0);
  g.computeVertexNormals();
  return g;
}

/** Grid lines every `step` inside an inset w x d rectangle, at height y. */
export function gridGeometry(w: number, d: number, step: number, y: number): BufferGeometry {
  const pts: number[] = [];
  const nx = Math.floor(w / 2 / step);
  const nz = Math.floor(d / 2 / step);
  for (let i = -nx; i <= nx; i++) pts.push(i * step, y, -d / 2, i * step, y, d / 2);
  for (let j = -nz; j <= nz; j++) pts.push(-w / 2, y, j * step, w / 2, y, j * step);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pts, 3));
  return g;
}
