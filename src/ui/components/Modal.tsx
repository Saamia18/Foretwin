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
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** The modal's visual panel. Exported so the kit page can show it inline. */
export function ModalPanel({ title, titleId, onClose, footer, children, className }: PanelProps) {
  return (
    <div className={cx('w-full max-w-md rounded-card border border-line bg-panel shadow-lift', className)}>
      <div className="flex items-start justify-between gap-3 px-5 pb-2 pt-5">
        <h2 id={titleId} className="text-lg text-ink">{title}</h2>
        {onClose && (
          <Button variant="ghost" size="sm" iconOnly aria-label="Close" onClick={onClose} icon={<X className="h-4 w-4" aria-hidden />} />
        )}
      </div>
      <div className="px-5 pb-5 text-sm text-muted">{children}</div>
      {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
    </div>
  );
}

interface ModalProps extends Omit<PanelProps, 'titleId' | 'onClose'> {
  open: boolean;
  onClose: () => void;
}

export function Modal({ open, onClose, ...panel }: ModalProps) {
  const ref = useDialog(open, onClose);
  const titleId = useId();
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/30 animate-[ft-fade-in_200ms_ease-out]" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative flex w-full justify-center animate-[ft-pop-in_260ms_var(--ease-out)] focus:outline-none"
      >
        <ModalPanel {...panel} titleId={titleId} onClose={onClose} />
      </div>
    </div>,
    document.body,
  );
}
