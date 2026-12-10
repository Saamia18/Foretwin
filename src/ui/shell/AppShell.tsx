import type { ReactNode } from 'react';
import type { Route } from '../../router';
import { DemoLayer } from '../demo/DemoLayer';
import { TourLayer } from '../tour/TourLayer';
import { BottomTabs } from './BottomTabs';
import { TopBar } from './TopBar';

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:rounded-pill focus:bg-panel focus:px-4 focus:py-2 focus:text-sm focus:shadow-lift"
      >
        Skip to content
      </a>
      <TopBar route={route} />
      <main id="main" tabIndex={-1} className="flex-1 pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))] focus:outline-none sm:pb-0">
        {children}
      </main>
      <BottomTabs route={route} />
      <DemoLayer />
      <TourLayer route={route} />
    </div>
  );
}
