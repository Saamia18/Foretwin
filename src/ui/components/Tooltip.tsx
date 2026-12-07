import { useId, useState, type ReactElement, cloneElement, type ReactNode } from 'react';
import { cx } from '../cx';

interface TooltipProps {
  content: ReactNode;
  /** A single focusable element. It receives aria-describedby. */
  children: ReactElement<{ 'aria-describedby'?: string }>;
  side?: 'top' | 'bottom';
  /** Horizontal anchor; use start/end near screen edges. */
  align?: 'center' | 'start' | 'end';
  /** Force open (used by the kit page). */
  open?: boolean;
}

/** Shows on hover and keyboard focus; Escape hides it. */
export function Tooltip({ content, children, side = 'top', align = 'center', open }: TooltipProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const visible = open ?? shown;
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setShown(true)}
      onMouseLeave={() => setShown(false)}
      onFocus={() => setShown(true)}
      onBlur={() => setShown(false)}
      onKeyDown={(e) => e.key === 'Escape' && setShown(false)}
    >
      {cloneElement(children, { 'aria-describedby': id })}
      <span
        id={id}
        role="tooltip"
        className={cx(
          'pointer-events-none absolute z-50 w-max max-w-[min(240px,calc(100vw-32px))] rounded-lg bg-ink px-2.5 py-1.5 text-xs text-panel shadow-lift',
          'transition duration-200 ease-out',
          side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
          align === 'center' ? 'left-1/2 -translate-x-1/2' : align === 'start' ? 'left-0' : 'right-0',
          visible ? 'opacity-100' : 'invisible opacity-0',
        )}
      >
        {content}
      </span>
    </span>
  );
}
