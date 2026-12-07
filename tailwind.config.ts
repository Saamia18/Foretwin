import type { Config } from 'tailwindcss';

// Every colour, font and radius reads from a CSS variable in src/styles/tokens.css.
// Colours are "R G B" triplets so opacity modifiers (bg-ok/20) work.
const rgb = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;
const names = [
  'canvas', 'panel', 'inset', 'line', 'ink', 'muted', 'faint',
  'ok', 'warn', 'crit', 'ok-ink', 'warn-ink', 'crit-ink', 'ok-tint', 'warn-tint', 'crit-tint',
  'primary', 'primary-hover', 'on-primary', 'focus',
] as const;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // lg (1100px) is the two-pane breakpoint; sm (640px) is where the bottom tab bar ends.
    screens: { sm: '640px', md: '768px', lg: '1100px', xl: '1280px', '2xl': '1440px' },
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      ...Object.fromEntries(names.map((n) => [n, rgb(n)])),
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
      borderRadius: { card: 'var(--radius-card)', pill: 'var(--radius-pill)' },
      boxShadow: { soft: 'var(--shadow-soft)', lift: 'var(--shadow-lift)' },
      transitionTimingFunction: { out: 'var(--ease-out)' },
      transitionDuration: { DEFAULT: '240ms' },
      height: { topbar: 'var(--topbar-h)', tabbar: 'var(--tabbar-h)' },
    },
  },
  plugins: [],
} satisfies Config;
