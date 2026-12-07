import tokensCss from '../../styles/tokens.css?raw';
import { contrastRatio, parseTokenTriplets, TEXT_PAIRS } from '../contrast';
import { KitSection } from './KitSection';

const tokens = parseTokenTriplets(tokensCss);
const SWATCHES = [
  'canvas', 'panel', 'inset', 'line', 'ink', 'muted', 'faint',
  'ok', 'warn', 'crit', 'primary', 'trace-vib',
] as const;
const toHex = (n: string) =>
  '#' + (tokens[n] ?? [0, 0, 0]).map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase();

const TYPE = [
  { cls: 'font-display text-2xl', label: 'Display 40' },
  { cls: 'font-display text-xl', label: 'Heading 28' },
  { cls: 'font-display text-lg', label: 'Title 20' },
  { cls: 'text-base', label: 'Body 16' },
  { cls: 'text-sm', label: 'Small 14' },
  { cls: 'text-xs', label: 'Caption 12' },
];

export function KitFoundations() {
  return (
    <>
      <KitSection title="Colour" note="Tokens from src/styles/tokens.css.">
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {SWATCHES.map((s) => (
            <li key={s} className="min-w-0">
              <div className="h-12 rounded-lg border border-line" style={{ background: `rgb(var(--${s}))` }} />
              <p className="mt-1.5 truncate text-xs font-medium text-ink">{s}</p>
              <p className="num text-xs text-muted">{toHex(s)}</p>
            </li>
          ))}
        </ul>
      </KitSection>

      <KitSection title="Text contrast" note="Computed from the tokens. WCAG AA needs 4.5:1 for body text.">
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {TEXT_PAIRS.map(([fg, bg]) => {
            const r = contrastRatio(tokens[fg]!, tokens[bg]!);
            return (
              <li
                key={`${fg}-${bg}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2"
                style={{ background: `rgb(var(--${bg}))`, color: `rgb(var(--${fg}))` }}
              >
                <span className="truncate text-sm font-medium">{fg} on {bg}</span>
                <span className="num shrink-0 text-sm">{r.toFixed(2)}:1</span>
              </li>
            );
          })}
        </ul>
      </KitSection>

      <KitSection title="Type" note="Fraunces headings, DM Sans body, JetBrains Mono numbers.">
        <div className="space-y-2">
          {TYPE.map((t) => (
            <div key={t.label} className="flex items-baseline gap-4">
              <span className="w-24 shrink-0 text-xs text-muted">{t.label}</span>
              <span className={`${t.cls} truncate text-ink`}>Line health</span>
            </div>
          ))}
          <div className="flex items-baseline gap-4">
            <span className="w-24 shrink-0 text-xs text-muted">Mono</span>
            <span className="num text-base text-ink">71.4 C · 2.83 mm/s · 6.10 bar</span>
          </div>
        </div>
      </KitSection>
    </>
  );
}
