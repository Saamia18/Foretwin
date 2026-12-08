/**
 * Preparation zone effects, all from simulator state:
 * - mixer: inflow streams while it produces (stop when the tank is full, i.e. blocked) and swirl
 *   streaks circling on the liquid surface while the agitator turns;
 * - product beads along the product pipes at the pump's speed, light teal over the teal pipe,
 *   warming towards peach after the heat exchanger as the product temperature rises;
 *   cavitation (the pump's own fault) makes the spacing irregular and sends up bubbles;
 * - chilled-water beads circulating at the chiller's speed.
 */
import { Color } from 'three';
import { PLANT } from '../../sim/config';
import { MATERIAL_CHAIN, ROLES, outboundMaterial } from '../../sim/graph';
import { MACHINES_LAYOUT } from '../plantLayout';
import { PROCESS } from '../palette';
import { ROUTES, world } from '../routes';
import { MIXER, MIXER_PORTS } from '../shells/mixer';
import { PUMP_PORTS } from '../shells/pump';
import type { Vec3 } from '../types';
import type { Emitter } from './emitters';
import { beadDistances, pointAt, polyline, type Polyline } from './paths';

const MIXER_ID = MATERIAL_CHAIN[0]!;
const PUMP_ID = ROLES.chilledFlow;
const CHILLER_ID = ROLES.chiller;
/** Bead speed along the pipe at full throughput, scene units per second. */
const PRODUCT_SPEED = 0.9;
const CHILLED_SPEED = 0.75;
const SPACING = 0.26;
const PRODUCT_BEAD = '#BFDDD9';
const CHILLED_BEAD = '#EEF5F8';

/** 0 at the chilled setpoint, 1 at the filler's quality-hold limit. */
export function productWarmth(productTemp: number): number {
  const { setpoint, tripLimit } = PLANT.product;
  return Math.min(1, Math.max(0, (productTemp - setpoint) / (tripLimit - setpoint)));
}

/** A cheap repeatable hash in [0, 1) for jitter. */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function prepEmitter(): Emitter {
  const product = ROUTES.filter((r) => r.kind === 'product').map((r) => ({ edge: r.edge, lines: r.paths.map(polyline) }));
  const chilled = ROUTES.filter((r) => r.kind === 'chilled').flatMap((r) => r.paths.map(polyline));
  const mixerOut = outboundMaterial(MIXER_ID)!.id;
  const [mx, mz] = MACHINES_LAYOUT[MIXER_ID].pos;
  const levelH = MIXER.window.y1 - MIXER.floorY - 0.05;
  const pumpOut = world(PUMP_ID, PUMP_PORTS.discharge);
  const warmC = new Color();
  const coolC = new Color(PRODUCT_BEAD);
  const hot = new Color(PROCESS.productWarm);
  const p: Vec3 = [0, 0, 0];
  let productTravel = 0;
  let chilledTravel = 0;
  let swirl = 0;

  const beads = (line: Polyline, travel: number, color: string | Color, scale: number, jitter: number, add: (x: number, y: number, z: number, s: number, c: string | Color) => void) => {
    for (const s of beadDistances(line.length, SPACING, travel)) {
      const j = jitter ? (hash(Math.floor((s - travel) / SPACING)) - 0.5) * jitter * SPACING : 0;
      pointAt(line, s + j, p);
      add(p[0], p[1], p[2], scale, color);
    }
  };

  return (ctx) => {
    const { fx, motion, machines, edges, plant, dt } = ctx;
    const pump = motion[PUMP_ID];
    const chill = motion[CHILLER_ID];
    productTravel += pump.speed * PRODUCT_SPEED * dt;
    chilledTravel += chill.speed * CHILLED_SPEED * dt;
    const cavitating = machines[PUMP_ID].ownFault === 'cavitation' && pump.speed > 0.05;
    warmC.copy(coolC).lerp(hot, productWarmth(plant.productTemp) * 0.85);
    const add = (x: number, y: number, z: number, s: number, c: string | Color) => fx.beads.add(x, y, z, s, undefined, c);

    for (const r of product) {
      r.lines.forEach((line, i) => {
        // After the heat exchanger (second leg of the pump-to-filler route) the product shows its temperature.
        const color = r.lines.length > 1 && i === 1 ? warmC : PRODUCT_BEAD;
        beads(line, productTravel, color, 1.75, cavitating && r.lines.length > 1 ? 0.8 : 0, add);
      });
    }
    for (const line of chilled) beads(line, chilledTravel, CHILLED_BEAD, 1.55, 0, add);

    // Cavitation bubbles rising from the pump discharge.
    if (cavitating) {
      for (let i = 0; i < 6; i++) {
        const u = (ctx.t * 0.6 + i / 6) % 1;
        fx.puffs.add(pumpOut[0] + (hash(i) - 0.5) * 0.12, pumpOut[1] + 0.05 + u * 0.35, pumpOut[2] + (hash(i + 9) - 0.5) * 0.12, 0.02 + 0.015 * (1 - u));
      }
    }

    // Mixer: inflow streams while producing; swirl streaks while the agitator turns (also when blocked).
    const mixer = machines[MIXER_ID];
    const fill = Math.min(1, Math.max(0, edges[mixerOut]?.fill ?? 0));
    const surface = MIXER.floorY + levelH * fill;
    if (mixer.runState === 'running' && mixer.throughput > 0.02 && !ctx.reduced) {
      // Water and syrup fall from the lid inlets; drawn just inside the window so they show through the glass.
      for (const port of [MIXER_PORTS.water, MIXER_PORTS.syrup]) {
        const top = MIXER.topY - 0.04;
        fx.streams.add(mx + port[0] * 0.6, top, mz + MIXER.r * 0.55, [1.6, Math.max(0.05, top - surface), 1.6]);
      }
    }
    const stirring = mixer.runState === 'running' || mixer.runState === 'blocked' || mixer.runState === 'starved';
    if (stirring && !ctx.reduced) swirl += dt * 1.6;
    for (let i = 0; i < 7; i++) {
      const a = swirl + (i / 7) * Math.PI * 2;
      const r = MIXER.r * (0.35 + 0.45 * hash(i + 3));
      fx.beads.add(mx + Math.cos(a) * r, surface + 0.005, mz + Math.sin(a) * r, [2.2, 0.25, 0.9], [0, -a, 0], '#A9CDC9');
    }
  };
}
