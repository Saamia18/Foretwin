/** Calm alert toasts (Warning and Critical escalations). Auto-dismiss after 8 s; also in the event log. */
import { useEffect } from 'react';
import { X } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import type { AlertToast } from '../live/mlBridge';
import { useLiveSim } from '../liveSim';

function Toast({ t }: { t: AlertToast }) {
  const dismiss = useLiveSim((s) => s.dismissToast);
  useEffect(() => {
    const id = setTimeout(() => dismiss(t.id), 8000);
    return () => clearTimeout(id);
  }, [t.id, dismiss]);
  return (
    <li className="pointer-events-auto flex w-[300px] max-w-[calc(100vw-24px)] items-start gap-2 rounded-card border border-line bg-panel p-3 shadow-lift">
      <StatusBadge level={t.level} size="sm" iconOnly />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{t.title}</p>
        <p className="text-xs text-muted">{t.text}</p>
      </div>
      <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pill text-muted hover:bg-inset hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
        <X aria-hidden className="h-4 w-4" />
      </button>
    </li>
  );
}

export function Toasts() {
  const toasts = useLiveSim((s) => s.toasts);
  return (
    <ol aria-live="polite" aria-label="Alerts" className="pointer-events-none fixed bottom-[calc(var(--tabbar-h)+12px)] right-3 z-50 flex flex-col gap-2 sm:bottom-4 sm:right-4">
      {toasts.map((t) => (
        <Toast key={t.id} t={t} />
      ))}
    </ol>
  );
}
