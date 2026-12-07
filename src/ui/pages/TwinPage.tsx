import { ArrowRight, Box, ShieldCheck } from 'lucide-react';
import { Card } from '../components/Card';
import { TwoPane } from '../shell/TwoPane';

const LINE = ['M1 Air compressor', 'M2 Coolant pump', 'M3 Drive motor', 'M4 Gearbox'];

function ScenePlaceholder() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 rounded-card border border-dashed border-line bg-inset/60 p-6 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-pill border border-line bg-panel shadow-soft">
        <Box aria-hidden className="h-6 w-6 text-muted" strokeWidth={1.75} />
      </span>
      <p className="font-display text-lg text-ink">3D factory floor</p>
      <p className="max-w-xs text-sm text-muted">The diorama scene arrives with the simulator.</p>
    </div>
  );
}

export function TwinPage() {
  return (
    <TwoPane scene={<ScenePlaceholder />}>
      <div>
        <h1 className="text-xl text-ink">The line</h1>
        <p className="mt-1 text-sm text-muted">See trouble before it stops the line.</p>
      </div>
      <Card title="Line overview" eyebrow="Upstream to downstream">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm text-ink">
          {LINE.map((m, i) => (
            <li key={m} className="flex items-center gap-2">
              <span className="rounded-pill border border-line bg-inset px-2.5 py-1">{m}</span>
              {i < LINE.length - 1 && <ArrowRight aria-hidden className="h-4 w-4 text-faint" />}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-muted">Live readings appear here once the simulator is running.</p>
      </Card>
      <Card title="Alerts">
        <div className="flex items-start gap-3 text-sm text-muted">
          <ShieldCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-ok-ink" />
          <p>No alerts yet. Alerts and recommendations are advisory only and never control a machine.</p>
        </div>
      </Card>
    </TwoPane>
  );
}
