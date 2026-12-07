/** Line production demand: random setpoints held for a while, smoothed by a first-order lag. */
import { DEMAND } from './config';
import { Rng, clamp, deriveSeed } from './rng';

export interface DemandState {
  level: number;
  setpoint: number;
  nextChange: number;
  rng: number;
}

export function initDemand(seed: number): DemandState {
  const rng = new Rng(deriveSeed(seed, 'demand'));
  const setpoint = rng.range(...DEMAND.setpointRange);
  const nextChange = rng.int(...DEMAND.holdRange);
  return { level: setpoint, setpoint, nextChange, rng: rng.state };
}

export function stepDemand(prev: DemandState, t: number): DemandState {
  const rng = new Rng(prev.rng);
  let { setpoint, nextChange } = prev;
  const uSet = rng.range(...DEMAND.setpointRange);
  const uHold = rng.int(...DEMAND.holdRange);
  const g = rng.gauss();
  if (t >= nextChange) {
    setpoint = uSet;
    nextChange = t + uHold;
  }
  const level = clamp(prev.level + (setpoint - prev.level) / DEMAND.tau + DEMAND.noise * g, 0, 1);
  return { level, setpoint, nextChange, rng: rng.state };
}
