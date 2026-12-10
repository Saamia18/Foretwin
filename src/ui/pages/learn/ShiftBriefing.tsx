import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowLeft, ClipboardCheck, Clock, Gauge, Target, Wrench } from 'lucide-react';
import { shiftBriefing } from '../../../learn/shift/briefing';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { useShift } from './shiftStore';

/** The Shift Manager briefing: goal, duration, actions and scoring, then Start. Shown before every new shift from the trail. */
export function ShiftBriefing() {
  const b = shiftBriefing();
  const { start, exit } = useShift.getState();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { window.scrollTo(0, 0); heading.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-6 sm:px-6">
      <button type="button" onClick={exit} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
        <ArrowLeft aria-hidden className="h-4 w-4" /> Back to the trail
      </button>
      <Card data-testid="shift-briefing" padded={false} className="p-5">
        <p className="text-xs uppercase tracking-wide text-muted">Final assessment · briefing</p>
        <h1 ref={heading} tabIndex={-1} className="mt-1 text-xl text-ink outline-none">Shift Manager</h1>
        <Section icon={Target} title="Your goal"><p>{b.goal}</p></Section>
        <Section icon={Clock} title="Duration"><p>{b.duration}</p></Section>
        <Section icon={Wrench} title="What you can do">
          <p className="mb-1 text-muted">Select a machine in the list or the 3D scene, then use its buttons:</p>
          <ul className="list-disc space-y-0.5 pl-5">{b.actions.map((a) => <li key={a.label}><span className="font-medium">{a.label}</span>: {a.detail}</li>)}</ul>
        </Section>
        <Section icon={Gauge} title="How it is scored">
          <ul className="list-disc space-y-0.5 pl-5">{b.scoring.map((s) => <li key={s}>{s}</li>)}</ul>
        </Section>
        <p className="mt-4 text-xs text-muted">All data is simulated. Alerts and model output are advisory only.</p>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          <Button variant="primary" icon={<ClipboardCheck aria-hidden className="h-4 w-4" />} onClick={start}>Start the shift</Button>
          <Button variant="ghost" onClick={exit}>Not now</Button>
        </div>
      </Card>
    </div>
  );
}

function Section({ icon: Icon, title, children }: { icon: typeof Target; title: string; children: ReactNode }) {
  return (
    <section className="mt-4">
      <h2 className="flex items-center gap-1.5 text-sm font-medium text-ink"><Icon aria-hidden className="h-4 w-4 text-muted" />{title}</h2>
      <div className="mt-1 text-sm leading-relaxed text-ink">{children}</div>
    </section>
  );
}
