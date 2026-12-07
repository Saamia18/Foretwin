import { useState } from 'react';
import { MousePointerClick } from 'lucide-react';
import {
  Button, Card, Drawer, DrawerPanel, Modal, ModalPanel, Skeleton, Sparkline, StatTile, StatusBadge,
  type TraceColor,
} from '../components';
import { KitCell, KitSection } from './KitSection';

/** Deterministic sample series for review only (not simulator output). */
function series(n: number, base: number, amp: number, drift: number, phase: number): number[] {
  return Array.from({ length: n }, (_, i) => base + amp * Math.sin(i / 4 + phase) + amp * 0.4 * Math.sin(i * 1.3 + phase) + drift * i);
}

const SAMPLES: Array<{ label: string; color: TraceColor; values: number[] }> = [
  { label: 'Temperature', color: 'trace-temp', values: series(48, 62, 1.2, 0.12, 0) },
  { label: 'Vibration', color: 'trace-vib', values: series(48, 2.4, 0.15, 0.01, 1) },
  { label: 'Pressure', color: 'trace-pres', values: series(48, 6.1, 0.08, -0.004, 2) },
  { label: 'Energy', color: 'trace-energy', values: series(48, 11, 0.6, 0, 3) },
];

export function KitData() {
  const [modal, setModal] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const temp = SAMPLES[0]!;
  const vib = SAMPLES[1]!;

  return (
    <>
      <KitSection title="Stat tiles and sparklines" note="Sample values for component review, not simulator output.">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Temperature" value="67.8" unit="C" status="normal" chart={<Sparkline values={temp.values} color="trace-temp" label="Sample temperature trace" />} />
          <StatTile label="Vibration RMS" value="2.91" unit="mm/s" status="watch" chart={<Sparkline values={vib.values} color="trace-vib" label="Sample vibration trace" />} />
          <StatTile label="Line pressure" value="5.42" unit="bar" status="warning" hint="Below nominal" />
          <StatTile label="Energy" value="14.6" unit="kW" status="critical" hint="Over budget" />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {SAMPLES.map((s) => (
            <div key={s.label}>
              <p className="mb-1 text-xs text-muted">{s.label}</p>
              <Sparkline values={s.values} color={s.color} label={`Sample ${s.label.toLowerCase()} trace`} />
            </div>
          ))}
        </div>
      </KitSection>

      <KitSection title="Cards and skeletons">
        <div className="grid gap-4 md:grid-cols-3">
          <Card title="Panel card" eyebrow="Default" action={<StatusBadge level="normal" size="sm" />}>
            <p className="text-sm text-muted">Ivory panel with a soft warm shadow.</p>
          </Card>
          <Card variant="inset" title="Inset card" eyebrow="Variant">
            <p className="text-sm text-muted">For nested or secondary content.</p>
          </Card>
          <Card interactive tabIndex={0} title="Interactive" eyebrow="Hover or focus">
            <p className="flex items-center gap-2 text-sm text-muted">
              <MousePointerClick aria-hidden className="h-4 w-4" /> Lifts 2px on hover.
            </p>
          </Card>
        </div>
        <div className="mt-4 grid grid-cols-[48px_1fr] items-center gap-4 rounded-card border border-line p-4 md:grid-cols-[48px_1fr_160px]">
          <Skeleton shape="circle" className="h-12 w-12" />
          <Skeleton shape="text" lines={3} />
          <Skeleton className="hidden h-16 md:block" />
        </div>
      </KitSection>

      <KitSection title="Modal and drawer" note="Inline previews below. Buttons open the real overlays (Escape closes, focus is trapped).">
        <div className="mb-4 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => setModal(true)}>Open modal</Button>
          <Button onClick={() => setDrawer(true)}>Open drawer</Button>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <KitCell label="Modal panel">
            <div className="flex w-full justify-center rounded-card bg-ink/20 p-4 sm:p-6">
              <ModalPanel title="Reset the line?" onClose={() => {}} footer={<><Button variant="ghost" size="sm">Cancel</Button><Button variant="primary" size="sm">Reset</Button></>}>
                All machines return to healthy and the clock restarts.
              </ModalPanel>
            </div>
          </KitCell>
          <KitCell label="Drawer panel">
            <div className="flex h-56 w-full justify-end overflow-hidden rounded-card bg-ink/20">
              <DrawerPanel title="M3 Drive motor" onClose={() => {}} className="max-w-[280px]">
                Readings, alerts and recommendations for one machine.
              </DrawerPanel>
            </div>
          </KitCell>
        </div>
        <Modal
          open={modal}
          onClose={() => setModal(false)}
          title="Reset the line?"
          footer={<><Button variant="ghost" size="sm" onClick={() => setModal(false)}>Cancel</Button><Button variant="primary" size="sm" onClick={() => setModal(false)}>Reset</Button></>}
        >
          All machines return to healthy and the clock restarts.
        </Modal>
        <Drawer open={drawer} onClose={() => setDrawer(false)} title="M3 Drive motor">
          Readings, alerts and recommendations for one machine.
        </Drawer>
      </KitSection>
    </>
  );
}
