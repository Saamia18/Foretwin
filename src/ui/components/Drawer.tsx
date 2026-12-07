import { useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cx } from '../cx';
import { Button } from './Button';
import { useDialog } from './useDialog';

interface PanelProps {
  title: string;
  titleId?: string;
  onClose?: () => void;
  children: ReactNode;
  className?: string;
}

/** The drawer's visual panel. Exported so the kit page can show it inline. */
export function DrawerPanel({ title, titleId, onClose, children, className }: PanelProps) {
  return (
    <div className={cx('flex h-full w-full flex-col border-l border-line bg-panel shadow-lift', className)}>
      <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line px-5">
        <h2 id={titleId} className="text-lg text-ink">{title}</h2>
        {onClose && (
          <Button variant="ghost" size="sm" iconOnly aria-label="Close" onClick={onClose} icon={<X className="h-4 w-4" aria-hidden />} />
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5 text-sm text-muted">{children}</div>
    </div>
  );
}

interface DrawerProps extends Omit<PanelProps, 'titleId' | 'onClose'> {
  open: boolean;
  onClose: () => void;
}

/** Slides in from the right; full width on phones. */
export function Drawer({ open, onClose, ...panel }: DrawerProps) {
  const ref = useDialog(open, onClose);
  const titleId = useId();
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[100]">
      <div className="absolute inset-0 bg-ink/30 animate-[ft-fade-in_200ms_ease-out]" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="absolute inset-y-0 right-0 w-full max-w-sm animate-[ft-slide-in_280ms_var(--ease-out)] focus:outline-none"
      >
        <DrawerPanel {...panel} titleId={titleId} onClose={onClose} />
      </div>
    </div>,
    document.body,
  );
}
