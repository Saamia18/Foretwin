import { useEffect, useRef } from 'react';
import { Compass, Pause, Play } from 'lucide-react';
import type { Route } from '../../router';
import { Button } from '../components/Button';
import { Tooltip } from '../components/Tooltip';
import { useShell } from '../shellStore';
import { startDemo, stopDemo } from '../../demo/browserRunner';
import { Wordmark } from './Logo';
import { NavPills } from './NavPills';
import { SimulatedPill } from './SimulatedPill';
import { SoundControls } from './SoundControls';
import { startTour } from '../tour/tourStore';

/**
 * Layout by width:
 *  phone (<640):      logo | actions, then the simulated pill on its own row; nav is the bottom tab bar
 *  640 to 1279:       logo | pill | actions, then nav pills on a second row
 *  1280 and wider:    logo | nav | pill | actions on one row
 * The header height is published as --header-h for sticky panes.
 */
export function TopBar({ route }: { route: Route }) {
  const ref = useRef<HTMLElement>(null);
  const demoMode = useShell((s) => s.demoMode);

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
        <div data-tour="simulated" className="order-5 basis-full sm:order-2 sm:ml-auto sm:basis-auto xl:order-3 xl:ml-0">
          <SimulatedPill />
        </div>
        <div className="order-2 ml-auto flex items-center gap-2 sm:order-3 sm:ml-0 xl:order-4">
          <Tooltip content={demoMode ? 'Stop the guided demo' : 'Hands-free 60-second tour of the live twin'} side="bottom">
            <Button
              variant={demoMode ? 'primary' : 'secondary'}
              size="sm"
              aria-pressed={demoMode}
              onClick={() => (demoMode ? stopDemo() : startDemo())}
              icon={demoMode ? <Pause aria-hidden className="h-4 w-4" /> : <Play aria-hidden className="h-4 w-4" />}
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
