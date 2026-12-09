import { Compass } from 'lucide-react';
import { Card } from '../components/Card';

/** Friendly 404 for unknown hash routes. */
export function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <Card className="text-center">
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-pill border border-line bg-inset">
          <Compass aria-hidden className="h-6 w-6 text-muted" />
        </span>
        <h1 className="text-xl text-ink">This part of the plant does not exist</h1>
        <p className="mt-2 text-sm text-muted">The link may be mistyped or out of date. Nothing on the line has stopped.</p>
        <a
          href="#/"
          className="mt-5 inline-flex h-10 items-center rounded-pill border border-primary bg-primary px-4 text-sm font-medium text-on-primary shadow-soft transition duration-200 ease-out hover:-translate-y-0.5 hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Back to the live twin
        </a>
      </Card>
    </div>
  );
}
