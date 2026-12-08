/**
 * Plant-level propagation, one sample at a time. Pure and noise-free: buffers, product
 * temperature and air pressure follow deterministic equations (docs/sim-spec.md section 4).
 *
 * Rates are computed from the buffer levels at the start of the sample, so every machine
 * sees the same snapshot and no buffer can go below 0 or above its capacity.
 */
import { BUFFERS, MACHINES, PLANT, type MaterialEdgeId } from './config';
import { EDGES, MATERIAL_CHAIN, MATERIAL_EDGES, ROLES, inboundMaterial, outboundMaterial, type EdgeId } from './graph';
import { clamp } from './rng';
import { MACHINE_IDS, type MachineId, type RunState } from './types';

export interface PlantState {
  /** Buffer content per material edge, sim-minutes of rated flow. */
  buffers: Record<MaterialEdgeId, number>;
  /** Product temperature at the filler, C. */
  productTemp: number;
  /** Compressed-air receiver pressure, bar. */
  airPressure: number;
  /** Consecutive samples with product above the trip limit. */
  holdCount: number;
  fillerHold: boolean;
  /** Low-air trip latch per air user. */
  airTrip: Partial<Record<MachineId, boolean>>;
}

export interface PlantInput {
  lineSpeed: number;
  ambient: number;
  /** Machine broken (health reached 0). */
  failed: Record<MachineId, boolean>;
  /** Operator stop in force. */
  stopped: Record<MachineId, boolean>;
  /** Capability from own faults, 0 to 1. */
  rateFactor: Record<MachineId, number>;
  /** Pressure factor from own faults (used for the air the compressor makes and a user's own leak). */
  pressFactor: Record<MachineId, number>;
}

export interface PlantStep {
  state: PlantState;
  /** Throughput per machine, 0 to 1. */
  rate: Record<MachineId, number>;
  runState: Record<MachineId, RunState>;
  /** Root-cause machine when another machine is limiting this one, else null. */
  cause: Record<MachineId, MachineId | null>;
  /** Pressure the plant sets on a machine's gauge (air users and the compressor). */
  pressure: Partial<Record<MachineId, number>>;
  /** Fill of every edge after this sample, 0 to 1 (see edgeFill). */
  edges: Record<EdgeId, number>;
}

const capacity = (e: MaterialEdgeId) => BUFFERS[e].minutes;
const AIR_NOMINAL = MACHINES[ROLES.airSource].press.base;

export function initPlant(ambient: number): PlantState {
  const buffers = {} as Record<MaterialEdgeId, number>;
  for (const e of MATERIAL_EDGES) buffers[e.id] = BUFFERS[e.id].target * capacity(e.id);
  return {
    buffers,
    productTemp: productTarget(ambient, 1, true),
    airPressure: AIR_NOMINAL,
    holdCount: 0,
    fillerHold: false,
    airTrip: Object.fromEntries(ROLES.airUsers.map((m) => [m, false])),
  };
}

function productTarget(ambient: number, chillerCapability: number, chillerUp: boolean): number {
  const P = PLANT.product;
  const cool = chillerUp ? Math.min(1, chillerCapability / P.capacityNeeded) : 0;
  return ambient - (ambient - P.setpoint) * cool;
}

/** Speed factor of an air user at pressure p: 1 above slowBelow, falling linearly to minSpeed at tripBelow. */
export function airSpeedFactor(p: number): number {
  const A = PLANT.air;
  if (p >= A.slowBelow) return 1;
  return A.minSpeed + (1 - A.minSpeed) * clamp((p - A.tripBelow) / (A.slowBelow - A.tripBelow), 0, 1);
}

function record<T>(v: T): Record<MachineId, T> {
  return Object.fromEntries(MACHINE_IDS.map((m) => [m, v])) as Record<MachineId, T>;
}

export function stepPlant(prev: PlantState, inp: PlantInput): PlantStep {
  const { chiller, chilled, airSource, airUsers, carrier, carried } = ROLES;
  const A = PLANT.air;
  const eps = PLANT.emptyEps;
  const up = (m: MachineId) => !inp.failed[m] && !inp.stopped[m];
  const runState = record<RunState | null>(null);
  const cause = record<MachineId | null>(null);
  const rate = record(0);
  const pressure: Partial<Record<MachineId, number>> = { [airSource]: prev.airPressure };

  // 1. Own reasons to be down.
  for (const m of MACHINE_IDS) {
    if (inp.failed[m]) runState[m] = 'failed';
    else if (inp.stopped[m]) runState[m] = 'tripped';
    if (runState[m]) cause[m] = m;
  }

  // 2. Supplies, from the plant variables at the start of the sample.
  if (up(chilled) && prev.fillerHold) {
    runState[chilled] = 'tripped';
    cause[chilled] = chiller;
  }
  const airTrip = { ...prev.airTrip };
  const airFactor = record(1);
  const globalAirLow = prev.airPressure < A.resumeAbove;
  for (const m of airUsers) {
    const p = prev.airPressure * inp.pressFactor[m];
    pressure[m] = p;
    airTrip[m] = prev.airTrip[m] ? p < A.resumeAbove : p < A.tripBelow;
    airFactor[m] = airSpeedFactor(p);
    if (up(m) && airTrip[m]) {
      runState[m] = 'tripped';
      cause[m] = globalAirLow ? airSource : m;
    }
  }
  const carrierUp = up(carrier);
  const carrierFactor = carrierUp ? inp.rateFactor[carrier] : 0;
  for (const m of carried) {
    if (!runState[m] && !carrierUp) {
      runState[m] = 'starved';
      cause[m] = carrier;
    }
  }

  // 3. Material chain: starved, blocked or running, using buffers at the start of the sample.
  for (const m of MATERIAL_CHAIN) {
    if (runState[m]) continue;
    const inE = inboundMaterial(m);
    const outE = outboundMaterial(m);
    const bin = inE ? prev.buffers[inE.id] : Infinity;
    const space = outE ? capacity(outE.id) - prev.buffers[outE.id] : Infinity;
    if (bin <= eps) {
      runState[m] = 'starved';
      continue;
    }
    if (space <= eps) {
      runState[m] = 'blocked';
      continue;
    }
    const fillOut = outE ? prev.buffers[outE.id] / capacity(outE.id) : 0;
    const want = outE ? inp.lineSpeed * (1 + PLANT.bufferGain * (BUFFERS[outE.id].target - fillOut)) : inp.lineSpeed;
    const supply = airFactor[m] * (carried.includes(m) ? carrierFactor : 1);
    const capability = inp.rateFactor[m] * supply;
    rate[m] = clamp(Math.min(want, capability, bin, space), 0, 1);
    runState[m] = 'running';
    // Slowed by a supply (not by its own fault): attribute to the supplying machine.
    if (capability < want) {
      if (airFactor[m] < 1 && prev.airPressure < A.slowBelow) cause[m] = airSource;
      else if (carried.includes(m) && carrierFactor < 1) cause[m] = carrier;
    }
  }

  // 4. Root causes: starvation passes downstream, blocking passes upstream.
  for (const m of MATERIAL_CHAIN) {
    const inE = inboundMaterial(m);
    if (runState[m] === 'starved' && !cause[m] && inE) cause[m] = cause[inE.from] ?? inE.from;
  }
  for (const m of [...MATERIAL_CHAIN].reverse()) {
    const outE = outboundMaterial(m);
    if (runState[m] === 'blocked' && !cause[m] && outE) cause[m] = cause[outE.to] ?? outE.to;
  }

  // 5. Utilities and the conveyor drive.
  for (const m of MACHINE_IDS) if (!runState[m]) runState[m] = 'running';
  rate[chiller] = up(chiller) ? clamp(inp.rateFactor[chiller], 0, 1) : 0;
  rate[carrier] = carrierUp ? clamp(Math.min(inp.lineSpeed, carrierFactor), 0, 1) : 0;
  rate[airSource] = up(airSource) ? clamp(prev.airPressure / AIR_NOMINAL, 0, 1) : 0;

  // 6. Buffers: in from upstream, out to downstream.
  const buffers = { ...prev.buffers };
  for (const e of MATERIAL_EDGES) {
    buffers[e.id] = clamp(prev.buffers[e.id] + rate[e.from] - rate[e.to], 0, capacity(e.id));
  }

  // 7. Plant variables: product temperature and air pressure (first-order lags).
  const P = PLANT.product;
  const productTemp = prev.productTemp + (productTarget(inp.ambient, inp.rateFactor[chiller], up(chiller)) - prev.productTemp) / P.tau;
  const holdCount = productTemp > P.tripLimit ? prev.holdCount + 1 : 0;
  const fillerHold = prev.fillerHold ? productTemp >= P.releaseBelow : holdCount >= P.tripDelay;
  const airTarget = up(airSource) ? AIR_NOMINAL * inp.pressFactor[airSource] : 0;
  const airPressure = prev.airPressure + (airTarget - prev.airPressure) / A.tau;

  const state: PlantState = { buffers, productTemp, airPressure, holdCount, fillerHold, airTrip };
  const final = runState as Record<MachineId, RunState>;
  for (const m of MACHINE_IDS) if (cause[m] === m) cause[m] = null;
  return { state, rate, runState: final, cause, pressure, edges: edgeFills(state, rate) };
}

/**
 * Fill of every edge, 0 to 1. Material: buffer content / capacity. Utility: how much of the
 * supply arrives (cooling delivered vs needed, air pressure / nominal). Carrier: belt speed.
 */
export function edgeFills(s: PlantState, rate: Record<MachineId, number>): Record<EdgeId, number> {
  const out = {} as Record<EdgeId, number>;
  const P = PLANT.product;
  for (const e of EDGES) {
    if (e.kind === 'material') out[e.id] = s.buffers[e.id as MaterialEdgeId] / capacity(e.id as MaterialEdgeId);
    else if (e.kind === 'carrier') out[e.id] = rate[e.from];
    else if (e.from === ROLES.chiller) out[e.id] = clamp(rate[e.from] / P.capacityNeeded, 0, 1);
    else out[e.id] = clamp(s.airPressure / AIR_NOMINAL, 0, 1);
  }
  return out;
}
