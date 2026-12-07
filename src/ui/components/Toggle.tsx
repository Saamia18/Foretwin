import { useId } from 'react';
import { cx } from '../cx';

interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  description?: string;
  /** Hide the visible label (still announced). */
  hideLabel?: boolean;
  className?: string;
}

export function Toggle({ label, checked, onChange, disabled, description, hideLabel, className }: ToggleProps) {
  const id = useId();
  return (
    <div className={cx('flex items-center justify-between gap-4', disabled && 'opacity-60', className)}>
      <div className={cx(hideLabel && 'sr-only')}>
        <label htmlFor={id} className="text-sm font-medium text-ink">{label}</label>
        {description && <p id={`${id}-d`} className="text-xs text-muted">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${id}-d` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-pill border transition duration-200 ease-out',
          checked ? 'border-primary bg-primary' : 'border-faint bg-line',
          disabled ? 'cursor-not-allowed' : 'cursor-pointer',
        )}
      >
        <span
          aria-hidden
          className={cx(
            'inline-block h-[18px] w-[18px] rounded-pill bg-panel shadow-soft transition-transform duration-200 ease-out',
            checked ? 'translate-x-[22px]' : 'translate-x-[2px]',
          )}
        />
      </button>
    </div>
  );
}
