import type { ReactNode } from 'react';

/**
 * At 1100px and wider: scene on the left (sticky, fills the viewport height),
 * panels on the right scrolling with the page. Below 1100px: stacked.
 */
export function TwoPane({ scene, children }: { scene: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1600px] gap-5 px-4 py-4 sm:px-6 sm:py-5 lg:grid lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_460px]">
      <div data-tour="scene" data-demo="scene" className="h-[58vh] min-h-[320px] sm:h-[56vh] lg:sticky lg:top-[calc(var(--header-h,64px)+20px)] lg:h-[calc(100dvh-var(--header-h,64px)-40px)] lg:min-h-[420px]">
        {scene}
      </div>
      <div className="mt-4 flex min-w-0 flex-col gap-4 lg:mt-0">{children}</div>
    </div>
  );
}
