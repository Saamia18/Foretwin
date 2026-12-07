import { Scan } from 'lucide-react';
import { Button } from '../ui/components/Button';
import { Toggle } from '../ui/components/Toggle';
import { cx } from '../ui/cx';
import { focus, useSceneStore } from './sceneStore';

/** Overlay controls: X-ray (gearbox casing) and back to the overview. */
export function SceneControls({ className }: { className?: string }) {
  const xray = useSceneStore((s) => s.xray);
  const setXray = useSceneStore((s) => s.setXray);
  const view = useSceneStore((s) => s.view);
  return (
    <div className={cx('flex items-center gap-2', className)}>
      <div className="flex h-9 items-center rounded-pill border border-line bg-panel/90 px-3 shadow-soft backdrop-blur-sm">
        <Toggle label="X-ray" checked={xray} onChange={setXray} className="gap-2.5" />
      </div>
      <Button
        size="sm"
        variant="secondary"
        icon={<Scan aria-hidden className="h-4 w-4" />}
        onClick={() => focus('overview')}
        aria-pressed={view === 'overview'}
        className="h-9 bg-panel/90 backdrop-blur-sm max-sm:w-9 max-sm:px-0"
        aria-label="Overview"
      >
        <span className="hidden sm:inline">Overview</span>
      </Button>
    </div>
  );
}
