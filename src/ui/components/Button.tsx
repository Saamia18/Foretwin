import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';
import { ui } from '../../audio/sfx';
import { cx } from '../cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  icon?: ReactNode;
  loading?: boolean;
  /** Square icon-only button. Requires aria-label. */
  iconOnly?: boolean;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-on-primary border-primary hover:bg-primary-hover hover:border-primary-hover shadow-soft',
  secondary: 'bg-panel text-ink border-line hover:border-muted/50 shadow-soft',
  ghost: 'bg-transparent text-ink border-transparent hover:bg-ink/[.06]',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, loading, iconOnly, disabled, className, children, type, onClick, onPointerEnter, ...rest },
  ref,
) {
  const isDisabled = disabled || loading;
  return (
    <button
      ref={ref}
      type={type ?? 'button'}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-pill border font-medium',
        'transition duration-200 ease-out',
        !isDisabled && variant !== 'ghost' && 'hover:-translate-y-0.5 active:translate-y-0',
        size === 'sm' ? 'h-8 text-sm' : 'h-10 text-sm',
        iconOnly ? (size === 'sm' ? 'w-8' : 'w-10') : size === 'sm' ? 'px-3' : 'px-4',
        VARIANTS[variant],
        isDisabled && 'cursor-not-allowed opacity-50 shadow-none',
        className,
      )}
      onClick={(e) => { ui.click(); onClick?.(e); }}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse' && !isDisabled) ui.hover(); onPointerEnter?.(e); }}
      {...rest}
    >
      {loading ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});
