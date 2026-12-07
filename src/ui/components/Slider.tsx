import { useId, type CSSProperties } from 'react';
import { cx } from '../cx';

interface SliderProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  /** Formats the displayed value. */
  format?: (v: number) => string;
  className?: string;
}

export function Slider({
  label, value, onChange, min = 0, max = 100, step = 1, unit, disabled, format, className,
}: SliderProps) {
  const id = useId();
  const fill = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const shown = format ? format(value) : String(value);
  return (
    <div className={cx('w-full', disabled && 'opacity-60', className)}>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-ink">{label}</label>
        <output htmlFor={id} className="num text-sm text-muted">
          {shown}{unit && <span className="ml-0.5">{unit}</span>}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className="ft-range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={unit ? `${shown} ${unit}` : shown}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--fill': `${fill}%` } as CSSProperties}
      />
    </div>
  );
}
