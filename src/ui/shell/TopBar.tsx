import { useEffect, useRef } from 'react';
import { Compass, Play, Square } from 'lucide-react';
import type { Route } from '../../router';
import { Button } from '../components/Button';
import { Tooltip } from '../components/Tooltip';
import { useShell } from '../shellStore';
import { startDemo, stopDemo } from '../../demo/browserRunner';
import { DEMO_SCRIPTS, demoFor } from '../../demo/pageScripts';
import { useShift } from '../pages/learn/shiftStore';
import { Wordmark } from './Logo';
import { NavPills } from './NavPills';
import { SoundControls } from './SoundControls';
import { startTour } from '../tour/tourStore';

/**
 * Layout by width:
 *  phone (<640):      logo | actions on one row; nav is the bottom tab bar
 *  640 to 1279:       logo | actions, then nav pills on a second row
 *  1280 and wider:    logo | nav | actions on one row
 * The header height is published as --header-h for sticky panes.
 */
export function TopBar({ route }: { route: Route }) {
  const ref = useRef<HTMLElement>(null);
  const demoMode = useShell((s) => s.demoMode);
  const shiftInProgress = useShift((s) => s.phase !== 'intro');
  const demo = DEMO_SCRIPTS[demoFor(route, shiftInProgress)];
  const demoHint = demo.id === 'twin' ? `Hands-free ${demo.seconds}-second tour of the live twin` : `Hands-free ${demo.seconds}-second tour of this page`;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const publish = () => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`);
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <header ref={ref} className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <div className="order-1">
          <Wordmark />
        </div>
        <NavPills
          route={route}
          className="order-4 hidden min-w-0 basis-full sm:block xl:order-2 xl:flex xl:flex-1 xl:basis-auto xl:justify-center"
        />
        <div className="order-2 ml-auto flex items-center gap-2 sm:order-3 xl:order-4">
          <Tooltip content={demoMode ? 'Stop the guided demo' : demoHint} side="bottom">
            <Button
              variant={demoMode ? 'primary' : 'secondary'}
              size="sm"
              aria-pressed={demoMode}
              onClick={() => (demoMode ? stopDemo() : startDemo(demo.id))}
              icon={demoMode ? <Square aria-hidden className="h-3.5 w-3.5" /> : <Play aria-hidden className="h-4 w-4" />}
              className="max-sm:w-8 max-sm:px-0"
              aria-label="Demo mode"
              data-tour="demo-button"
            >
              <span className="hidden sm:inline">{demoMode ? 'Stop demo' : 'Demo'}</span>
            </Button>
          </Tooltip>
          <Tooltip content={demoMode ? 'Not available during the demo' : 'Replay the tour of this page'} side="bottom">
            <Button size="sm" iconOnly disabled={demoMode} onClick={() => startTour()} aria-label="Replay tour" data-tour="tour-button"
              icon={<Compass aria-hidden className="h-4 w-4" />} />
          </Tooltip>
          <SoundControls />
        </div>
      </div>
    </header>
  );
}
