import { Route as RouteIcon, Square } from 'lucide-react';
import { Toggle } from '../ui/components/Toggle';
import { cx } from '../ui/cx';
import { focus, useSceneStore } from './sceneStore';
import { ZONE_VIEWS, type ViewName, type ZoneView } from './types';

const VIEWS: Array<{ view: ViewName; label: string; short: string }> = [
  { view: 'overview', label: 'Overview', short: 'All' },
  ...(Object.keys(ZONE_VIEWS) as ZoneView[]).map((v) => ({ view: v, label: ZONE_VIEWS[v].label, short: ZONE_VIEWS[v].label.slice(0, 4) })),
];

/** Overlay controls: X-ray (the selected machine's internals) and the view selector (overview and the three zones). */
export function SceneControls({ className, reduced = false }: { className?: string; reduced?: boolean }) {
  const following = useSceneStore((s) => s.following);
  const xray = useSceneStore((s) => s.xray);
  const selected = useSceneStore((s) => s.selected);
  const xrayAll = useSceneStore((s) => s.xrayAll);
  const setXray = useSceneStore((s) => s.setXray);
  const view = useSceneStore((s) => s.view);
  return (
    <div className={cx('flex items-center gap-2', className)}>
      <div role="group" aria-label="Camera view" className="flex h-9 items-center gap-0.5 rounded-pill border border-line bg-panel/90 p-0.5 shadow-soft backdrop-blur-sm">
        {VIEWS.map(({ view: v, label, short }) => (
          <button
            key={v}
            type="button"
            onClick={() => focus(v)}
            aria-pressed={view === v}
            aria-label={`${label} view`}
            className={cx(
              'h-full rounded-pill px-2.5 text-xs font-medium transition duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink',
              view === v ? 'bg-ink text-panel' : 'text-muted hover:bg-inset hover:text-ink',
            )}
          >
            <span className="sm:hidden">{short}</span>
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          const s = useSceneStore.getState();
          // Under reduced motion there is no glide: jump straight to the line view.
          if (reduced) focus('line');
          else if (s.following) s.stopFollow();
          else s.startFollow();
        }}
        aria-pressed={following}
        title="Follow the bottle from mixer to pallet"
        className="flex h-9 items-center gap-1.5 rounded-pill border border-line bg-panel/90 px-3 text-xs font-medium text-ink shadow-soft backdrop-blur-sm transition duration-200 ease-out hover:bg-inset focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
      >
        {following ? <Square aria-hidden className="h-3.5 w-3.5" /> : <RouteIcon aria-hidden className="h-3.5 w-3.5" />}
        <span className="hidden sm:inline">{following ? 'Stop following' : 'Follow the bottle'}</span>
        <span className="sr-only sm:hidden">{following ? 'Stop following' : 'Follow the bottle'}</span>
      </button>
      <div className="flex h-9 items-center rounded-pill border border-line bg-panel/90 px-3 shadow-soft backdrop-blur-sm">
        {/* Which machine is x-rayed; phones show just "X-ray" to keep the row on screen. */}
        <span aria-hidden className="mr-2.5 whitespace-nowrap text-sm font-medium text-ink">
          X-ray<span className="hidden sm:inline">{xray && xrayAll ? ' all' : ` ${selected}`}</span>
        </span>
        <Toggle label={xray && xrayAll ? 'X-ray all machines' : `X-ray ${selected}`} hideLabel checked={xray} onChange={setXray} />
        {xray && (
          <button
            type="button"
            onClick={() => useSceneStore.getState().setXrayAll(!xrayAll)}
            aria-pressed={xrayAll}
            title={xrayAll ? 'X-ray only the selected machine' : 'X-ray every machine at once'}
            className={`ml-2.5 rounded-pill border px-2.5 py-0.5 text-xs font-medium transition duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink ${
              xrayAll ? 'border-ink bg-ink text-panel' : 'border-line bg-inset text-ink hover:bg-panel'
            }`}
          >
            All
          </button>
        )}
      </div>
    </div>
  );
}
