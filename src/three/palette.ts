/**
 * Scene colours. UI tokens are read from the CSS variables in tokens.css so the
 * scene and the page share one source of truth; clay colours are scene-only.
 */
import { Color } from 'three';
import type { SceneStatus } from './types';

const FALLBACK: Record<string, string> = {
  canvas: '#F5EEDC',
  ok: '#8A9A6B',
  warn: '#D8A24A',
  crit: '#C8643B',
  faint: '#9A917E',
  ink: '#2E2A24',
  line: '#E3D8C0',
};

/** Reads a "R G B" token as #RRGGBB; falls back outside the browser (tests). */
export function tokenHex(name: string): string {
  const fb = FALLBACK[name] ?? '#808080';
  if (typeof document === 'undefined') return fb;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
  const parts = raw.split(/\s+/).map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return fb;
  return '#' + parts.map((n) => n.toString(16).padStart(2, '0')).join('');
}

/** Matte clay palette: ivory and sand bodies, terracotta accents, warm darks. No pure black or white. */
export const CLAY = {
  ivory: '#F3EBDD',
  sand: '#DCCBAA',
  sandDeep: '#C7B28B',
  terracotta: '#C8643B',
  dark: '#4A4339',
  metal: '#9E9483',
  slabTop: '#ECE0C6',
  slabSide: '#DCCAA6',
  grid: '#D3C3A2',
  belt: '#8C7E6A',
  amber: '#E3A957',
} as const;

/**
 * Process colours: what flows through the plant. Never used for status (status is
 * sage / mustard / terracotta with an icon and a label).
 */
export const PROCESS = {
  product: '#6FA3A0',
  /** Warm product when the chiller fails (the teal shifts towards this). */
  productWarm: '#E3A48A',
  chilled: '#A9C7D6',
  glass: '#C9D3C8',
  cap: '#4A4339',
  label: '#F3EBDD',
  labelBand: '#4F6D7A',
  carton: '#D9C9A8',
  air: '#A7B48E',
  frost: '#E4EEF2',
} as const;

const HEAT_STOPS = [new Color(CLAY.ivory), new Color(CLAY.amber), new Color(CLAY.terracotta)];

/** Normal running (heat up to 0.25) stays cream. */
export const HEAT_CREAM_UNTIL = 0.25;
export const HEAT_AMBER_AT = 0.6;

/** Heat 0..1 -> cream up to 0.25, amber at 0.6, terracotta at 1. */
export function heatColor(heat: number, out: Color = new Color()): Color {
  const h = Math.min(1, Math.max(0, Number.isFinite(heat) ? heat : 0));
  const [a, b, c] = HEAT_STOPS as [Color, Color, Color];
  if (h <= HEAT_CREAM_UNTIL) return out.copy(a);
  if (h < HEAT_AMBER_AT) return out.lerpColors(a, b, (h - HEAT_CREAM_UNTIL) / (HEAT_AMBER_AT - HEAT_CREAM_UNTIL));
  return out.lerpColors(b, c, (h - HEAT_AMBER_AT) / (1 - HEAT_AMBER_AT));
}

export function statusHex(status: SceneStatus): string {
  switch (status) {
    case 'normal':
      return tokenHex('ok');
    case 'watch':
    case 'warning':
      return tokenHex('warn');
    case 'critical':
      return tokenHex('crit');
    case 'stopped':
      return tokenHex('faint');
  }
}

/** Mixes a colour towards its own grey by k (0 = unchanged, 1 = grey). */
export function desaturate(color: Color, k: number, out: Color = new Color()): Color {
  const l = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  return out.setRGB(color.r + (l - color.r) * k, color.g + (l - color.g) * k, color.b + (l - color.b) * k);
}
