import type { Config } from 'tailwindcss';

// Every colour, font and radius reads from a CSS variable defined in
// src/styles/tokens.css, so the design tokens have a single source of truth.
// Colours are stored as "R G B" triplets so Tailwind opacity modifiers work.
const rgb = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      canvas: rgb('canvas'),
      panel: rgb('panel'),
      inset: rgb('inset'),
      line: rgb('line'),
      ink: rgb('ink'),
      muted: rgb('muted'),
      faint: rgb('faint'),
      ok: rgb('ok'),
      warn: rgb('warn'),
      crit: rgb('crit'),
      primary: rgb('primary'),
      'on-primary': rgb('on-primary'),
      trace: {
        temp: rgb('trace-temp'),
        vib: rgb('trace-vib'),
        pres: rgb('trace-pres'),
        energy: rgb('trace-energy'),
      },
    },
    fontFamily: {
      display: 'var(--font-display)',
      sans: 'var(--font-body)',
      mono: 'var(--font-mono)',
    },
    fontSize: {
      xs: ['12px', '16px'],
      sm: ['14px', '20px'],
      base: ['16px', '24px'],
      lg: ['20px', '28px'],
      xl: ['28px', '36px'],
      '2xl': ['40px', '48px'],
    },
    extend: {
      borderRadius: {
        card: 'var(--radius-card)',
        pill: 'var(--radius-pill)',
      },
      boxShadow: {
        soft: 'var(--shadow-soft)',
      },
    },
  },
  plugins: [],
} satisfies Config;
