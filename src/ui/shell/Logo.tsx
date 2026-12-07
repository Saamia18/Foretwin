/** Foretwin mark: two overlapping rounded squares, the twin and its source. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false">
      <rect x="3" y="10" width="18" height="18" rx="5" className="fill-crit" />
      <rect x="11" y="4" width="18" height="18" rx="5" fill="none" className="stroke-ink" strokeWidth="2.25" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <a href="#/" className="group flex shrink-0 items-center gap-2 rounded-pill pr-1" aria-label="Foretwin, go to the twin">
      <LogoMark />
      <span className="font-display text-lg font-semibold tracking-tight text-ink">Foretwin</span>
    </a>
  );
}
