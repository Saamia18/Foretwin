import { BUFFERS, MACHINES, OUTPUT, PLANT } from '../../../sim/config';
import { EDGES } from '../../../sim/graph';
import { faultMode } from '../../../sim/faultCatalog';
import { MACHINE_IDS } from '../../../sim/types';
import { faultLabel } from '../../live/labels';
import { Bullets, Section, Table } from './Section';

const ZONE_NAME = { preparation: 'Preparation', line: 'Line', utilities: 'Conveying and utilities' } as const;
const KIND_NAME = { material: 'Material flow', utility: 'Utility supply', carrier: 'Carrier (belt drive)' } as const;

/** The plant model, generated from the simulator config so it cannot drift from the code. */
export function PlantModel() {
  const machines = MACHINE_IDS.map((id) => {
    const m = MACHINES[id];
    const faults = m.faults.filter((f) => f !== 'sensor_dropout' && f !== 'shock');
    const list = faults.map((f) => `${faultLabel(f)} (${faultMode(f)})`).join(', ');
    return [<span className="font-mono tabular-nums">{id}</span>, m.name, ZONE_NAME[m.zone], m.type, list];
  });
  const edges = EDGES.map((e) => {
    const buf = e.kind === 'material' ? BUFFERS[e.id as keyof typeof BUFFERS] : undefined;
    return [
      <span className="font-mono tabular-nums">{`${e.from} → ${e.to}`}</span>,
      KIND_NAME[e.kind],
      e.what,
      buf ? `${buf.label}: ${buf.minutes} sim-min, ${buf.bottles} bottles` : '–',
    ];
  });
  return (
    <Section id="plant" title="The plant model (simplified)">
      <p>
        A simplified beverage bottling plant: nine machines in three zones and eleven typed connections. Every machine
        reports temperature, vibration, pressure and energy once per simulated minute, plus its load. Rated output is{' '}
        {OUTPUT.ratedBottlesPerMinute} bottles per sim-minute, packed {OUTPUT.bottlesPerCarton} to a carton.
      </p>
      <Table caption="Machines" head={['ID', 'Machine', 'Zone', 'Type', 'Faults it can get']} rows={machines} />
      <p className="text-xs text-muted">Every machine can also get sensor dropout and shock (a short transient that must not raise an alert).</p>
      <Table caption="Connections" head={['Edge', 'Kind', 'Carries', 'Buffer']} rows={edges} />
      <h3 className="pt-1 text-base text-ink">How a failure spreads</h3>
      <Bullets
        items={[
          'Starvation: when a machine stops, the next one keeps running until its inbound buffer empties, then it is starved.',
          'Blocking: the machine before it keeps running until its outbound buffer fills, then it is blocked (for the mixer, the tank is full).',
          `Chiller loss: product temperature rises; above ${PLANT.product.tripLimit} °C for ${PLANT.product.tripDelay} samples the filler goes into a quality hold (tripped).`,
          `Air loss: the capper and packer slow below ${PLANT.air.slowBelow} bar and stop below ${PLANT.air.tripBelow} bar.`,
          'Conveyor drive stop: the capper, labeller and packer are starved at once, and the filler is blocked when its outbound buffer fills.',
        ]}
      />
      <p className="rounded-card border border-line bg-inset p-3 text-muted">
        Buffer sizes, delays, limits and costs are illustrative numbers chosen to make the behaviour visible. The plant is not
        a validated model of any real plant.
      </p>
    </Section>
  );
}
