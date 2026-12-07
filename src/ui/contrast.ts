/** WCAG 2.x contrast helpers. Pure, no DOM. */

export type RGB = readonly [number, number, number];

export function parseHex(hex: string): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m || !m[1]) throw new Error(`Bad hex colour: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance([r, g, b]: RGB): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: RGB, b: RGB): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Reads `--name: R G B;` declarations from a CSS source string. */
export function parseTokenTriplets(css: string): Record<string, RGB> {
  const out: Record<string, RGB> = {};
  const re = /--([a-z0-9-]+):\s*(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})\s*;/gi;
  for (const m of css.matchAll(re)) {
    out[m[1] as string] = [Number(m[2]), Number(m[3]), Number(m[4])];
  }
  return out;
}

/** Text/background pairs used by the UI. Every one must reach 4.5:1. */
export const TEXT_PAIRS: ReadonlyArray<readonly [fg: string, bg: string]> = [
  ['ink', 'canvas'], ['ink', 'panel'], ['ink', 'inset'],
  ['muted', 'canvas'], ['muted', 'panel'], ['muted', 'inset'],
  ['on-primary', 'primary'], ['on-primary', 'primary-hover'],
  ['ok-ink', 'ok-tint'], ['warn-ink', 'warn-tint'], ['crit-ink', 'crit-tint'],
  ['ok-ink', 'panel'], ['warn-ink', 'panel'], ['crit-ink', 'panel'],
  ['ok-ink', 'canvas'], ['warn-ink', 'canvas'], ['crit-ink', 'canvas'],
  ['trace-vib', 'panel'],
];
