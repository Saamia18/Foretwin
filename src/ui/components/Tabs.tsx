import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { ui } from '../../audio/sfx';
import { cx } from '../cx';

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
  disabled?: boolean;
}

interface TabsProps<T extends string> {
  items: ReadonlyArray<TabItem<T>>;
  value: T;
  onChange: (id: T) => void;
  label: string;
  size?: 'sm' | 'md';
  className?: string;
}

/** Segmented pill tabs. Arrow keys, Home and End move between tabs (WAI-ARIA tabs pattern). */
export function Tabs<T extends string>({ items, value, onChange, label, size = 'md', className }: TabsProps<T>) {
  const base = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const enabled = items.map((t, i) => (t.disabled ? -1 : i)).filter((i) => i >= 0);

  const onKey = (e: KeyboardEvent, index: number) => {
    const pos = enabled.indexOf(index);
    let next: number | undefined;
    if (e.key === 'ArrowRight') next = enabled[(pos + 1) % enabled.length];
    else if (e.key === 'ArrowLeft') next = enabled[(pos - 1 + enabled.length) % enabled.length];
    else if (e.key === 'Home') next = enabled[0];
    else if (e.key === 'End') next = enabled[enabled.length - 1];
    if (next === undefined) return;
    e.preventDefault();
    const item = items[next];
    if (item) { ui.hover(); onChange(item.id); }
    refs.current[next]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cx('inline-flex max-w-full gap-1 overflow-x-auto rounded-pill border border-line bg-inset p-1.5 no-scrollbar', className)}
    >
      {items.map((t, i) => {
        const selected = t.id === value;
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={`${base}-${t.id}`}
            role="tab"
            type="button"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            disabled={t.disabled}
            onClick={() => { if (!selected) ui.click(); onChange(t.id); }}
            onKeyDown={(e) => onKey(e, i)}
            className={cx(
              'whitespace-nowrap rounded-pill font-medium transition duration-200 ease-out',
              size === 'sm' ? 'h-7 px-3 text-xs' : 'h-8 px-3.5 text-sm',
              selected ? 'bg-panel text-ink shadow-soft' : 'text-muted hover:text-ink',
              t.disabled && 'cursor-not-allowed opacity-50 hover:text-muted',
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
