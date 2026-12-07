import { KitControls } from './KitControls';
import { KitData } from './KitData';
import { KitFoundations } from './KitFoundations';

/** Design system reference: every component in every state, for one-screenshot review. */
export function KitPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8">
      <header className="mb-6">
        <h1 className="text-xl text-ink sm:text-2xl">Kit</h1>
        <p className="mt-1 text-sm text-muted">Every component in every state. Values on this page are samples for review.</p>
      </header>
      <div className="flex flex-col gap-5">
        <KitFoundations />
        <KitControls />
        <KitData />
      </div>
    </div>
  );
}
