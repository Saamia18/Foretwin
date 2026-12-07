import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../cx';

interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  variant?: 'panel' | 'inset';
  /** Adds the 2px hover lift. Use for clickable cards. */
  interactive?: boolean;
  title?: ReactNode;
  eyebrow?: ReactNode;
  action?: ReactNode;
  padded?: boolean;
}

export function Card({
  variant = 'panel',
  interactive = false,
  title,
  eyebrow,
  action,
  padded = true,
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <section
      className={cx(
        'rounded-card border border-line',
        variant === 'panel' ? 'bg-panel shadow-soft' : 'bg-inset',
        interactive &&
          'transition duration-300 ease-out hover:-translate-y-0.5 hover:shadow-lift focus-within:shadow-lift',
        padded && 'p-4 sm:p-5',
        className,
      )}
      {...rest}
    >
      {(title || action || eyebrow) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {eyebrow && <p className="text-xs font-medium uppercase tracking-wider text-muted">{eyebrow}</p>}
            {title && <h3 className="text-lg text-ink">{title}</h3>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
