/** Soft radial textures generated at runtime (no image files). White; tint with material colour. */
import { DataTexture, LinearFilter, RGBAFormat } from 'three';

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Alpha profile: 'ring' peaks at radius 0.8 and fades both ways; 'dot' fades from the centre. */
export function glowAlpha(kind: 'ring' | 'dot', r: number): number {
  if (r >= 1) return 0;
  if (kind === 'dot') return Math.pow(1 - smoothstep(0, 1, r), 1.6);
  const inner = smoothstep(0.64, 0.8, r);
  const outer = 1 - smoothstep(0.8, 0.96, r);
  return inner * outer;
}

export function glowTexture(kind: 'ring' | 'dot', size = 64): DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const a = glowAlpha(kind, Math.hypot(dx, dy) * 2);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.magFilter = LinearFilter;
  t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
