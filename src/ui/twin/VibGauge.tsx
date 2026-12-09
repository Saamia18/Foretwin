/** Radial vibration gauge with display bands (see live/gauge.ts). SVG, re-rendered with the 10 Hz snapshot. */
import type { ChannelSpec } from '../../sim/config';
import { cx } from '../cx';
import { GAUGE_SWEEP, arcPath, bandOf, gaugeAngle, gaugeZones } from '../live/gauge';

const BAND_WORD = { ok: 'Within the healthy band', warn: 'Raised', crit: 'Above the fixed limit' } as const;

export function VibGauge({ value, spec, stale }: { value: number; spec: ChannelSpec; stale: boolean }) {
  const z = gaugeZones(spec);
  const a = (v: number) => gaugeAngle(v, z.max);
  const start = -GAUGE_SWEEP / 2;
  const band = bandOf(value, z);
  const ok = Number.isFinite(value);
  const cx0 = 80;
  const cy0 = 78;
  return (
    <figure className="flex flex-col items-center">
      <svg viewBox="0 0 160 124" className="w-full max-w-[200px]" role="img" aria-label={`Vibration ${ok ? value.toFixed(2) : 'no reading'} millimetres per second. ${ok ? BAND_WORD[band] : ''}`}>
        <path d={arcPath(cx0, cy0, 60, start, a(z.warn))} className="stroke-ok" strokeWidth={10} fill="none" strokeLinecap="round" />
        <path d={arcPath(cx0, cy0, 60, a(z.warn) + 2, a(z.limit))} className="stroke-warn" strokeWidth={10} fill="none" />
        <path d={arcPath(cx0, cy0, 60, a(z.limit) + 2, start + GAUGE_SWEEP)} className="stroke-crit" strokeWidth={10} fill="none" strokeLinecap="round" />
        <g
          className={cx('transition-transform duration-300 ease-out motion-reduce:transition-none', stale || !ok ? 'text-faint' : 'text-ink')}
          style={{ transform: `rotate(${a(ok ? value : 0)}deg)`, transformOrigin: `${cx0}px ${cy0}px` }}
        >
          <line x1={cx0} y1={cy0 + 8} x2={cx0} y2={cy0 - 50} stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" />
        </g>
        <circle cx={cx0} cy={cy0} r={5} className="fill-ink" />
        <text x={cx0} y={cy0 + 28} textAnchor="middle" className={cx('font-mono text-[18px]', stale ? 'fill-muted' : 'fill-ink')} style={{ fontVariantNumeric: 'tabular-nums' }}>
          {ok ? value.toFixed(2) : '--'}
        </text>
        <text x={cx0} y={cy0 + 42} textAnchor="middle" className="fill-muted text-[10px]">mm/s RMS</text>
      </svg>
      <figcaption className="text-center text-xs text-muted">
        Vibration · <span className="text-ink">{ok ? BAND_WORD[band] : 'No reading'}</span>
        <br />
        limit <span className="num">{spec.limit.toFixed(2)}</span>
      </figcaption>
    </figure>
  );
}
